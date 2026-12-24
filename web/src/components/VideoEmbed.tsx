import { useState } from 'react'
import { isMissingVideoThumbnail, youtubeThumbnail } from '../lib/youtube'

interface Props {
  videoId: string
  title: string
}

/**
 * A YouTube video that costs one image until it is tapped. The player itself
 * is several hundred kilobytes, which is too much to load on every recipe.
 */
export function VideoEmbed({ videoId, title }: Props) {
  const [state, setState] = useState<'poster' | 'playing' | 'gone'>('poster')

  if (state === 'gone') return <VideoGone />

  if (state === 'playing') {
    return (
      <div className="video">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    )
  }

  return (
    <button type="button" className="video video--poster" onClick={() => setState('playing')}>
      <img
        src={youtubeThumbnail(videoId, 'poster')}
        alt=""
        onLoad={(event) => {
          if (isMissingVideoThumbnail(event.currentTarget)) setState('gone')
        }}
        onError={() => setState('gone')}
      />
      <span className="video__play" aria-hidden="true" />
      <span className="visually-hidden">Pornește videoclipul: {title}</span>
    </button>
  )
}

/** Shown in place of a video that YouTube no longer has. */
export function VideoGone() {
  return <p className="video-gone">Videoclipul nu mai este disponibil pe YouTube.</p>
}
