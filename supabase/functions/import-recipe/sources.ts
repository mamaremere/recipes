// Reading what was pasted: a recipe page, a YouTube video, or plain text.
// Nothing here knows about the model or the database.

/** What was read, ready to hand to the model. */
export interface Material {
  kind: 'text' | 'page' | 'youtube'
  /** The source, part by part, each under a label. */
  text: string
  sourceUrl: string | null
  sourceName: string | null
  videoUrl: string | null
  imageUrl: string | null
  /** What was tried and what came back, kept with the import for looking back. */
  trace: Record<string, unknown>
}

/** A failure whose message is written for the person who pasted the link. */
export class SourceError extends Error {}

export interface SourceRecipe {
  name: string | null
  description: string | null
  servings: string | null
  ingredients: string[]
  steps: { group: string | null; text: string }[]
  image: string | null
  author: string | null
  video: string | null
}

const PAGE_TEXT_LIMIT = 30_000
// Short, because the whole import has to fit in the function's running time.
const FETCH_TIMEOUT_MS = 10_000
// Says what it is. Some sites refuse anything that is not a browser, and for
// those the person pastes the text instead.
const USER_AGENT = 'Mozilla/5.0 (compatible; recipe-importer/1.0)'

// Links in a video description that are never the written recipe.
const NOT_A_RECIPE_HOST =
  /(^|\.)(youtube\.com|youtu\.be|instagram\.com|facebook\.com|tiktok\.com|twitter\.com|x\.com|pinterest\.[a-z.]+|amazon\.[a-z.]+|amzn\.to|patreon\.com|linktr\.ee|discord\.gg|discord\.com|twitch\.tv|spotify\.com|paypal\.com|ko-fi\.com|bit\.ly|geni\.us|threads\.net|snapchat\.com)$/i

/** The id of the video a YouTube link points to, or null for any other link. */
export function youtubeVideoId(link: string): string | null {
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  const id =
    host === 'youtu.be'
      ? url.pathname.slice(1).split('/')[0]
      : host === 'youtube.com' || host === 'youtube-nocookie.com'
        ? url.pathname === '/watch'
          ? url.searchParams.get('v')
          : (/^\/(shorts|embed|live|v)\/([^/?]+)/.exec(url.pathname)?.[2] ?? null)
        : null
  return id && /^[\w-]{6,20}$/.test(id) ? id : null
}

/** The first http(s) link in the text, when the text is nothing but that link. */
export function onlyLink(text: string): string | null {
  const typed = text.trim()
  if (!/^https?:\/\/\S+$/i.test(typed)) return null
  try {
    return new URL(typed).toString()
  } catch {
    return null
  }
}

/** Links in a video description that could lead to the written recipe, in order. */
export function recipeLinks(description: string): string[] {
  const links: string[] = []
  for (const match of description.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
    const link = match[0].replace(/[.,;:!?]+$/, '')
    try {
      const url = new URL(link)
      if (NOT_A_RECIPE_HOST.test(url.hostname)) continue
      if (!links.includes(url.toString())) links.push(url.toString())
    } catch {
      // Not a link after all.
    }
  }
  return links
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  deg: '°',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  hellip: '…',
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole
    const point = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10)
    return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole
  })
}

/** Plain text from something that may hold HTML tags, as recipe fields often do. */
function plain(value: unknown): string | null {
  if (typeof value === 'number') return String(value)
  if (typeof value !== 'string') return null
  const text = decodeEntities(value.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
  return text === '' ? null : text
}

function firstOf(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRecipeNode(node: Record<string, unknown>): boolean {
  const type = node['@type']
  return type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))
}

/** The schema.org Recipe inside a parsed JSON-LD block, wherever it sits. */
function findRecipeNode(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 6) return null
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findRecipeNode(item, depth + 1)
      if (found) return found
    }
    return null
  }
  if (!isRecord(value)) return null
  if (isRecipeNode(value)) return value
  return findRecipeNode(value['@graph'], depth + 1) ?? findRecipeNode(value['mainEntity'], depth + 1)
}

function stepsFrom(value: unknown, group: string | null = null): { group: string | null; text: string }[] {
  if (typeof value === 'string') {
    // One block of text: its lines are the steps.
    return value
      .split(/\r?\n+/)
      .map((line) => plain(line))
      .filter((line): line is string => line !== null)
      .map((text) => ({ group, text }))
  }
  if (Array.isArray(value)) return value.flatMap((item) => stepsFrom(item, group))
  if (!isRecord(value)) return []
  if (value['@type'] === 'HowToSection' || Array.isArray(value['itemListElement'])) {
    return stepsFrom(value['itemListElement'], plain(value['name']) ?? group)
  }
  const text = plain(value['text']) ?? plain(value['name'])
  return text === null ? [] : [{ group, text }]
}

function imageFrom(value: unknown): string | null {
  const first = firstOf(value)
  const url = typeof first === 'string' ? first : isRecord(first) ? first['url'] : null
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null
}

function nameFrom(value: unknown): string | null {
  const first = firstOf(value)
  return typeof first === 'string' ? plain(first) : isRecord(first) ? plain(first['name']) : null
}

/**
 * The recipe a page describes in its structured data, or null when it has
 * none. Most recipe blogs carry this for search engines, and it is far cleaner
 * than the page's text.
 */
export function recipeInPage(html: string): SourceRecipe | null {
  const blocks = html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)
  for (const block of blocks) {
    let parsed: unknown
    try {
      parsed = JSON.parse(block[1] ?? '')
    } catch {
      continue
    }
    const node = findRecipeNode(parsed)
    if (!node) continue

    const ingredients = (Array.isArray(node['recipeIngredient']) ? node['recipeIngredient'] : [])
      .map((line) => plain(line))
      .filter((line): line is string => line !== null)
    const steps = stepsFrom(node['recipeInstructions'])
    if (ingredients.length === 0 && steps.length === 0) continue

    const video = firstOf(node['video'])
    const videoLink = isRecord(video) ? (video['embedUrl'] ?? video['contentUrl']) : null
    return {
      name: plain(node['name']),
      description: plain(node['description']),
      servings: plain(firstOf(node['recipeYield'])),
      ingredients,
      steps,
      image: imageFrom(node['image']),
      author: nameFrom(node['author']) ?? nameFrom(node['publisher']),
      video: typeof videoLink === 'string' ? videoLink : null,
    }
  }
  return null
}

/** A structured recipe as labelled text for the model. */
export function recipeAsText(recipe: SourceRecipe): string {
  const lines: string[] = []
  if (recipe.name) lines.push(`NAME: ${recipe.name}`)
  if (recipe.servings) lines.push(`YIELD: ${recipe.servings}`)
  if (recipe.description) lines.push(`DESCRIPTION: ${recipe.description}`)
  lines.push('INGREDIENTS:', ...recipe.ingredients.map((line) => `- ${line}`))
  lines.push('INSTRUCTIONS:')
  let group: string | null = null
  let number = 0
  for (const step of recipe.steps) {
    if (step.group !== group) {
      group = step.group
      if (group) lines.push(`[${group}]`)
    }
    number += 1
    lines.push(`${number}. ${step.text}`)
  }
  return lines.join('\n')
}

function metaContent(html: string, property: string): string | null {
  const tag = new RegExp(`<meta[^>]*(?:property|name)\\s*=\\s*["']${property}["'][^>]*>`, 'i').exec(html)?.[0]
  const content = tag ? /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag) : null
  return plain(content?.[1] ?? content?.[2])
}

/** The readable text of a page, without scripts, styles and markup. */
export function pageText(html: string): string {
  const text = html
    .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
  return decodeEntities(text)
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, PAGE_TEXT_LIMIT)
}

async function fetchPage(link: string): Promise<{ html: string; status: number }> {
  const url = new URL(link)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new SourceError('Linkul nu este o adresă de pagină web.')
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en,ro;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  return { html: response.ok ? await response.text() : '', status: response.status }
}

const hostOf = (link: string) => new URL(link).hostname.replace(/^www\./, '')

async function readPage(link: string): Promise<Material> {
  let page: { html: string; status: number }
  try {
    page = await fetchPage(link)
  } catch (error) {
    if (error instanceof SourceError) throw error
    throw new SourceError('Nu am putut deschide pagina. Lipește textul rețetei în locul linkului.')
  }
  if (page.status === 404 || page.status === 410) throw new SourceError('Pagina nu există. Verifică linkul.')
  if (page.html === '') {
    throw new SourceError(
      `Site-ul nu a vrut să-mi arate pagina (răspuns ${page.status}). Lipește textul rețetei în locul linkului.`,
    )
  }

  const recipe = recipeInPage(page.html)
  const site = metaContent(page.html, 'og:site_name')
  const video = recipe?.video && youtubeVideoId(recipe.video) ? recipe.video : null
  const body = recipe
    ? `RECIPE DATA (the page's own structured data):\n${recipeAsText(recipe)}`
    : `PAGE TEXT:\n${pageText(page.html)}`

  return {
    kind: 'page',
    text: [`SOURCE: web page`, `URL: ${link}`, site ? `SITE: ${site}` : null, '', body]
      .filter((line) => line !== null)
      .join('\n'),
    sourceUrl: link,
    sourceName: site ?? recipe?.author ?? hostOf(link),
    videoUrl: video ? `https://www.youtube.com/watch?v=${youtubeVideoId(video)}` : null,
    imageUrl: recipe?.image ?? metaContent(page.html, 'og:image'),
    trace: { kind: 'page', status: page.status, structured: recipe !== null, html_chars: page.html.length },
  }
}

async function readVideo(link: string, videoId: string, youtubeKey: string | undefined): Promise<Material> {
  if (!youtubeKey) throw new SourceError('Lipsește cheia pentru YouTube, deci nu pot citi videoclipuri.')

  const api = new URL('https://www.googleapis.com/youtube/v3/videos')
  api.searchParams.set('part', 'snippet')
  api.searchParams.set('id', videoId)
  api.searchParams.set('key', youtubeKey)
  const response = await fetch(api, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!response.ok) {
    throw new SourceError(`YouTube nu mi-a dat datele videoclipului (răspuns ${response.status}).`)
  }
  const data = (await response.json()) as { items?: { snippet?: Record<string, unknown> }[] }
  const snippet = data.items?.[0]?.snippet
  if (!snippet) throw new SourceError('Videoclipul nu există sau nu este public.')

  const title = typeof snippet['title'] === 'string' ? snippet['title'] : ''
  const description = typeof snippet['description'] === 'string' ? snippet['description'] : ''
  const channel = typeof snippet['channelTitle'] === 'string' ? snippet['channelTitle'] : null

  // The written recipe, when the description links to one.
  const tried: { link: string; outcome: string }[] = []
  let linked: { link: string; recipe: SourceRecipe } | null = null
  for (const candidate of recipeLinks(description).slice(0, 2)) {
    try {
      const page = await fetchPage(candidate)
      const recipe = page.html === '' ? null : recipeInPage(page.html)
      tried.push({ link: candidate, outcome: recipe ? 'recipe' : page.html === '' ? `status ${page.status}` : 'no recipe data' })
      if (recipe) {
        linked = { link: candidate, recipe }
        break
      }
    } catch {
      tried.push({ link: candidate, outcome: 'could not open' })
    }
  }

  const parts = [
    'SOURCE: YouTube video',
    `URL: ${link}`,
    channel ? `CHANNEL: ${channel}` : null,
    `TITLE: ${title}`,
    '',
    'VIDEO DESCRIPTION:',
    description.trim() === '' ? '(empty)' : description.trim(),
  ]
  if (linked) {
    parts.push('', `WRITTEN RECIPE LINKED FROM THE DESCRIPTION (${linked.link}):`, recipeAsText(linked.recipe))
  }

  return {
    kind: 'youtube',
    text: parts.filter((line) => line !== null).join('\n'),
    sourceUrl: link,
    sourceName: channel,
    videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
    imageUrl: null,
    trace: { kind: 'youtube', description_chars: description.length, links_tried: tried, linked_recipe: linked?.link ?? null },
  }
}

/** Reads what the person pasted: a link to a page or a video, or the recipe's own text. */
export async function gather(
  input: { url: string | null; text: string | null },
  youtubeKey: string | undefined,
): Promise<Material> {
  const link = input.url?.trim() || (input.text ? onlyLink(input.text) : null)
  if (link) {
    const videoId = youtubeVideoId(link)
    return videoId ? await readVideo(link, videoId, youtubeKey) : await readPage(link)
  }

  const text = input.text?.trim() ?? ''
  if (text.length < 20) throw new SourceError('Textul e prea scurt ca să fie o rețetă.')
  return {
    kind: 'text',
    text: `SOURCE: text pasted by the cook\n\nTEXT:\n${text.slice(0, PAGE_TEXT_LIMIT)}`,
    sourceUrl: null,
    sourceName: null,
    videoUrl: null,
    imageUrl: null,
    trace: { kind: 'text', chars: text.length },
  }
}
