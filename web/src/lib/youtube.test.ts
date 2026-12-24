import { describe, expect, it } from 'vitest'
import { isMissingVideoThumbnail, youtubeId, youtubeThumbnail } from './youtube'

describe('youtubeId', () => {
  it('reads the id from the link shapes YouTube uses', () => {
    expect(youtubeId('https://youtu.be/8fZYYfnuYxs')).toBe('8fZYYfnuYxs')
    expect(youtubeId('https://youtu.be/8fZYYfnuYxs?si=abc')).toBe('8fZYYfnuYxs')
    expect(youtubeId('https://www.youtube.com/watch?v=8fZYYfnuYxs&t=10s')).toBe('8fZYYfnuYxs')
    expect(youtubeId('https://www.youtube.com/shorts/8fZYYfnuYxs')).toBe('8fZYYfnuYxs')
  })

  it('is null for anything else', () => {
    expect(youtubeId(null)).toBeNull()
    expect(youtubeId('https://natashaskitchen.com/some-recipe/')).toBeNull()
    expect(youtubeId('not a link')).toBeNull()
  })
})

describe('youtubeThumbnail', () => {
  it('picks the size for where the image is shown', () => {
    expect(youtubeThumbnail('8fZYYfnuYxs', 'list')).toBe('https://i.ytimg.com/vi/8fZYYfnuYxs/mqdefault.jpg')
    expect(youtubeThumbnail('8fZYYfnuYxs', 'poster')).toBe('https://i.ytimg.com/vi/8fZYYfnuYxs/hqdefault.jpg')
  })
})

describe('isMissingVideoThumbnail', () => {
  it('recognises the placeholder YouTube sends for a removed video', () => {
    expect(isMissingVideoThumbnail({ naturalWidth: 120, naturalHeight: 90 })).toBe(true)
    expect(isMissingVideoThumbnail({ naturalWidth: 320, naturalHeight: 180 })).toBe(false)
  })
})
