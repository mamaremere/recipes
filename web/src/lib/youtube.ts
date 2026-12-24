/** The video id of a YouTube link, or null when the link is not YouTube. */
export function youtubeId(url: string | null): string | null {
  if (!url) return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const host = parsed.hostname.replace(/^(www\.|m\.)/, '')
  const id =
    host === 'youtu.be'
      ? parsed.pathname.slice(1).split('/')[0]
      : host === 'youtube.com' || host === 'youtube-nocookie.com'
        ? (parsed.searchParams.get('v') ?? /^\/(?:shorts|embed|live)\/([^/]+)/.exec(parsed.pathname)?.[1])
        : undefined
  return id && /^[\w-]{6,}$/.test(id) ? id : null
}

/** A still from the video: 320 px wide for lists, 480 px for the player poster. */
export function youtubeThumbnail(videoId: string, size: 'list' | 'poster'): string {
  return `https://i.ytimg.com/vi/${videoId}/${size === 'list' ? 'mqdefault' : 'hqdefault'}.jpg`
}

/**
 * YouTube answers for a video that no longer exists with a 120×90 grey
 * placeholder, not an error, so the size is the only sign the video is gone.
 */
export function isMissingVideoThumbnail(image: { naturalWidth: number; naturalHeight: number }): boolean {
  return image.naturalWidth === 120 && image.naturalHeight === 90
}
