// Asks YouTube, through its public oEmbed endpoint, who published each legacy
// recipe's video, and writes the answers to sources.json next to this file.
// build-seed.mjs uses them to name each recipe's source.
//
//   node scripts/legacy/fetch-sources.mjs
//
// No API key is needed. A video YouTube no longer knows is recorded as
// unavailable, so the app can say so instead of showing a broken player.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const recipes = JSON.parse(readFileSync(resolve(here, '../../recipes.json'), 'utf8')).recipes

const sources = {}
for (const recipe of recipes) {
  const url = recipe.videoLink.trim()
  const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`)
  if (response.ok) {
    const video = await response.json()
    sources[url] = { available: true, channel: video.author_name, title: video.title }
  } else if (response.status === 404 || response.status === 401 || response.status === 403) {
    sources[url] = { available: false }
  } else {
    throw new Error(`${url}: YouTube answered ${response.status}. Nothing written; try again later.`)
  }
  console.log(`${sources[url].available ? 'ok     ' : 'missing'}  ${recipe.name}`)
}

writeFileSync(resolve(here, 'sources.json'), `${JSON.stringify(sources, null, 2)}\n`)
const missing = Object.values(sources).filter((source) => !source.available).length
console.log(`\nWrote sources.json: ${recipes.length - missing} videos found, ${missing} no longer on YouTube.`)
