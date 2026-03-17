import { useState } from 'react'

export default function PhotoCard({ photo, onClick, onLike }) {
  const [loaded, setLoaded] = useState(false)

  function handleLikeClick(e) {
    e.stopPropagation()   // don't open lightbox
    onLike(photo.filename)
  }

  return (
    <div
      className={`photo-card ${photo.liked ? 'photo-card--liked' : ''}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && onClick()}
      aria-label={`Open ${photo.filename}`}
    >
      {/* skeleton until image loads */}
      {!loaded && <div className="photo-card__skeleton-img" />}

      <img
        src={photo.url}
        alt={photo.filename}
        loading="lazy"
        className={`photo-card__img ${loaded ? 'photo-card__img--visible' : ''}`}
        onLoad={() => setLoaded(true)}
      />

      {/* hover overlay with filename */}
      <div className="photo-card__overlay">
        <span className="photo-card__filename">{photo.filename}</span>
      </div>

      {/* per-card like button — always visible when liked, visible on hover otherwise */}
      <button
        className={`photo-card__like-btn ${photo.liked ? 'photo-card__like-btn--liked' : ''}`}
        onClick={handleLikeClick}
        aria-label={photo.liked ? 'Unlike' : 'Like'}
        title={photo.liked ? 'Unlike' : 'Like'}
      >
        {photo.liked ? <HeartFilled /> : <HeartOutline />}
      </button>
    </div>
  )
}

function HeartFilled() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
    </svg>
  )
}

function HeartOutline() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z"/>
    </svg>
  )
}
