import { useEffect, useCallback } from 'react'
import { api } from '../api'

export default function Lightbox({ photos, index, onClose, onNavigate, onLike }) {
  const photo = photos[index]
  const hasPrev = index > 0
  const hasNext = index < photos.length - 1

  // Keyboard navigation
  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape')      onClose()
      if (e.key === 'ArrowLeft')   onNavigate(-1)
      if (e.key === 'ArrowRight')  onNavigate(1)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, onNavigate])

  // Lock scroll while open
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  const handleLike = useCallback(() => {
    onLike(photo.blobName || photo.filename)
  }, [onLike, photo.blobName, photo.filename])

  const handleDownload = useCallback(() => {
    const a = document.createElement('a')
    a.href = photo.url || api.downloadUrl(photo.filename)
    a.download = photo.filename
    a.click()
  }, [photo.url, photo.filename])

  return (
    <>
      {/* backdrop */}
      <div className="lb-backdrop" onClick={onClose} />

      {/* panel */}
      <div className="lightbox" role="dialog" aria-modal="true" aria-label={photo.filename}>

        {/* close */}
        <button className="lb-close" onClick={onClose} aria-label="Close">&#x2715;</button>

        {/* nav arrows */}
        <button
          className="lb-nav lb-nav--prev"
          onClick={() => onNavigate(-1)}
          disabled={!hasPrev}
          aria-label="Previous photo"
        >
          &#8249;
        </button>
        <button
          className="lb-nav lb-nav--next"
          onClick={() => onNavigate(1)}
          disabled={!hasNext}
          aria-label="Next photo"
        >
          &#8250;
        </button>

        {/* image */}
        <div className="lb-img-wrapper">
          <img
            key={photo.url}            /* re-mounts on photo change for fade-in */
            src={photo.url}
            alt={photo.filename}
            className="lb-img"
          />
        </div>

        {/* counter */}
        <div className="lb-counter">{index + 1} / {photos.length}</div>

        {/* toolbar */}
        <div className="lb-toolbar">
          <span className="lb-filename">{photo.filename}</span>
          <div className="lb-actions">
            <button
              className={`lb-action-btn ${photo.liked ? 'lb-action-btn--liked' : ''}`}
              onClick={handleLike}
              aria-label={photo.liked ? 'Unlike' : 'Like'}
            >
              <HeartIcon filled={photo.liked} />
              {photo.liked ? 'Liked' : 'Like'}
            </button>
            <button className="lb-action-btn" onClick={handleDownload} aria-label="Download photo">
              <DownloadIcon />
              Download
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

function HeartIcon({ filled }) {
  return (
    <svg className="lb-heart" viewBox="0 0 24 24" aria-hidden="true">
      {filled
        ? <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
        : <path d="M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z"/>
      }
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 16l-5-5h3V4h4v7h3l-5 5zm-7 3h14v2H5v-2z"/>
    </svg>
  )
}
