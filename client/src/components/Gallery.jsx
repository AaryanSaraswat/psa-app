import { useState, useEffect, useCallback, useMemo } from 'react'
import { api } from '../api'
import PhotoCard from './PhotoCard'
import Lightbox from './Lightbox'

export default function Gallery({ displayName, onLogout, onSwitchAzure }) {
  const [photos, setPhotos] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')         // 'all' | 'liked'
  const [lightboxIndex, setLightboxIndex] = useState(null)

  useEffect(() => {
    api.getPhotos()
      .then(data => setPhotos(data.photos ?? []))
      .catch(() => setPhotos([]))
      .finally(() => setLoading(false))
  }, [])

  // Derived lists — stable references via useMemo
  const likedPhotos   = useMemo(() => photos.filter(p => p.liked), [photos])
  const visiblePhotos = useMemo(
    () => filter === 'liked' ? likedPhotos : photos,
    [filter, photos, likedPhotos]
  )

  // ── Like toggle ─────────────────────────────────────
  const handleLike = useCallback(async (filename) => {
    try {
      const { liked } = await api.toggleLike(filename)

      setPhotos(prev => prev.map(p => p.filename === filename ? { ...p, liked } : p))

      // In liked-only view, unlike removes the photo from the visible list.
      // Adjust or close the lightbox so the index stays valid.
      if (filter === 'liked' && !liked) {
        setLightboxIndex(idx => {
          if (idx === null) return null
          // photos is the closure value — compute new liked count from it
          const newCount = photos.filter(p => p.liked && p.filename !== filename).length
          if (newCount === 0) return null
          return Math.min(idx, newCount - 1)
        })
      }
    } catch { /* ignore */ }
  }, [filter, photos])

  // ── Filter tabs ──────────────────────────────────────
  const handleFilterChange = useCallback((next) => {
    setFilter(next)
    setLightboxIndex(null)   // always close lightbox when switching views
  }, [])

  // ── Lightbox ─────────────────────────────────────────
  const openLightbox  = useCallback((index) => setLightboxIndex(index), [])
  const closeLightbox = useCallback(() => setLightboxIndex(null), [])

  const navigate = useCallback((delta) => {
    setLightboxIndex(prev => {
      if (prev === null) return null
      const next = prev + delta
      if (next < 0 || next >= visiblePhotos.length) return prev
      return next
    })
  }, [visiblePhotos.length])

  return (
    <div className="gallery-screen">

      {/* ── Header ── */}
      <header className="gallery-header">
        <h2 className="gallery-title">
          <span className="gallery-title__name">{displayName}</span>'s Photos
          {!loading && (
            <span className="gallery-title__count">
              {photos.length} photo{photos.length !== 1 ? 's' : ''}
            </span>
          )}
        </h2>

        <div className="header-actions">
          <button
            className="btn btn-outline"
            onClick={onSwitchAzure}
            title="Browse Azure Storage photos"
          >
            <CloudIcon />
            Azure Photos
          </button>

          <button
            className="btn btn-liked"
            onClick={api.downloadLiked}
            disabled={likedPhotos.length === 0}
            title="Download liked photos as ZIP"
          >
            <HeartIcon />
            Liked ({likedPhotos.length})
          </button>

          <button
            className="btn btn-outline"
            onClick={api.downloadAll}
            disabled={photos.length === 0}
            title="Download all as ZIP"
          >
            <DownloadIcon />
            Download All
          </button>

          <button className="btn btn-ghost" onClick={onLogout}>
            Logout
          </button>
        </div>
      </header>

      {/* ── Filter tabs ── */}
      {!loading && (
        <div className="filter-bar">
          <button
            className={`filter-tab ${filter === 'all' ? 'filter-tab--active' : ''}`}
            onClick={() => handleFilterChange('all')}
          >
            All
            <span className="filter-tab__badge">{photos.length}</span>
          </button>
          <button
            className={`filter-tab ${filter === 'liked' ? 'filter-tab--active' : ''}`}
            onClick={() => handleFilterChange('liked')}
          >
            <HeartIcon />
            Liked
            <span className="filter-tab__badge filter-tab__badge--like">{likedPhotos.length}</span>
          </button>
        </div>
      )}

      {/* ── Grid ── */}
      <main className="gallery-main">
        {loading ? (
          <div className="photo-grid">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="photo-card photo-card--skeleton" />
            ))}
          </div>
        ) : visiblePhotos.length === 0 ? (
          filter === 'liked' ? <EmptyLikedState /> : <EmptyState />
        ) : (
          <div className="photo-grid">
            {visiblePhotos.map((photo, index) => (
              <PhotoCard
                key={photo.filename}
                photo={photo}
                onClick={() => openLightbox(index)}
                onLike={handleLike}
              />
            ))}
          </div>
        )}
      </main>

      {/* ── Lightbox ── */}
      {lightboxIndex !== null && visiblePhotos[lightboxIndex] && (
        <Lightbox
          photos={visiblePhotos}
          index={lightboxIndex}
          onClose={closeLightbox}
          onNavigate={navigate}
          onLike={handleLike}
        />
      )}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="empty-state">
      <svg className="empty-icon" viewBox="0 0 24 24">
        <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-1 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>
      </svg>
      <p>No photos found in your folder.</p>
      <p className="empty-hint">Add images to <code>photos/your-id/</code> and refresh.</p>
    </div>
  )
}

function EmptyLikedState() {
  return (
    <div className="empty-state">
      <svg className="empty-icon" viewBox="0 0 24 24">
        <path d="M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z"/>
      </svg>
      <p>No liked photos yet.</p>
      <p className="empty-hint">Click the ♥ on any photo to like it.</p>
    </div>
  )
}

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" style={{ width: 14, height: 14, fill: 'currentColor' }}>
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" style={{ width: 16, height: 16, fill: 'currentColor' }}>
      <path d="M12 16l-5-5h3V4h4v7h3l-5 5zm-7 3h14v2H5v-2z"/>
    </svg>
  )
}

function CloudIcon() {
  return (
    <svg viewBox="0 0 24 24" style={{ width: 16, height: 16, fill: 'currentColor' }}>
      <path d="M19.35 10.04A7.49 7.49 0 0012 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 000 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"/>
    </svg>
  )
}
