import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { api } from '../api'
import Lightbox from './Lightbox'

// In-memory cache so previously fetched camera photos are instant
const photoCache = new Map() // key: "day/camera" → photos[]

function cacheKey(day, camera) { return `${day}/${camera}` }

export default function AzureGallery({ displayName, onLogout }) {
  const [folders, setFolders] = useState([])       // [{ name, cameras }]
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Currently selected day + camera
  const [selectedDay, setSelectedDay] = useState(null)
  const [selectedCamera, setSelectedCamera] = useState(null)

  // Photos for current selection
  const [photos, setPhotos] = useState([])
  const [photosLoading, setPhotosLoading] = useState(false)
  const [filter, setFilter] = useState('all')  // 'all' | 'liked'

  // Lightbox
  const [lightboxIndex, setLightboxIndex] = useState(null)

  // Track prefetch requests to avoid duplicates
  const prefetchedRef = useRef(new Set())

  // Fetch folder structure on mount
  useEffect(() => {
    api.getAzureFolders()
      .then(data => setFolders(data.days ?? []))
      .catch(err => setError(err.message || 'Failed to load folders'))
      .finally(() => setLoading(false))
  }, [])

  // Fetch photos when day+camera changes (with cache)
  useEffect(() => {
    if (!selectedDay || !selectedCamera) {
      setPhotos([])
      return
    }

    const key = cacheKey(selectedDay, selectedCamera)

    // Serve from cache instantly
    if (photoCache.has(key)) {
      setPhotos(photoCache.get(key))
      setPhotosLoading(false)
      return
    }

    setPhotosLoading(true)
    api.getAzurePhotos(selectedDay, selectedCamera)
      .then(data => {
        const result = data.photos ?? []
        photoCache.set(key, result)
        setPhotos(result)
      })
      .catch(() => setPhotos([]))
      .finally(() => setPhotosLoading(false))
  }, [selectedDay, selectedCamera])

  // Background prefetch: when a day is selected, prefetch all its cameras
  useEffect(() => {
    if (!selectedDay || folders.length === 0) return

    const day = folders.find(d => d.name === selectedDay)
    if (!day) return

    day.cameras.forEach(cam => {
      const key = cacheKey(selectedDay, cam)
      if (photoCache.has(key) || prefetchedRef.current.has(key)) return
      prefetchedRef.current.add(key)

      api.getAzurePhotos(selectedDay, cam)
        .then(data => { photoCache.set(key, data.photos ?? []) })
        .catch(() => {})
    })
  }, [selectedDay, folders])

  // Derived lists
  const likedPhotos = useMemo(() => photos.filter(p => p.liked), [photos])
  const visiblePhotos = useMemo(
    () => filter === 'liked' ? likedPhotos : photos,
    [filter, photos, likedPhotos]
  )

  function handleSelectDay(dayName) {
    if (selectedDay === dayName) {
      setSelectedDay(null)
      setSelectedCamera(null)
    } else {
      setSelectedDay(dayName)
      setSelectedCamera(null)
    }
    setFilter('all')
    setLightboxIndex(null)
  }

  function handleSelectCamera(cameraName) {
    setSelectedCamera(cameraName)
    setFilter('all')
    setLightboxIndex(null)
  }

  // Like toggle
  const handleLike = useCallback(async (filename) => {
    // filename here is actually blobName
    try {
      const { liked } = await api.toggleAzureLike(filename)

      setPhotos(prev => {
        const updated = prev.map(p => p.blobName === filename ? { ...p, liked } : p)
        // Update cache too
        if (selectedDay && selectedCamera) {
          photoCache.set(cacheKey(selectedDay, selectedCamera), updated)
        }
        return updated
      })

      if (filter === 'liked' && !liked) {
        setLightboxIndex(idx => {
          if (idx === null) return null
          const newCount = photos.filter(p => p.liked && p.blobName !== filename).length
          if (newCount === 0) return null
          return Math.min(idx, newCount - 1)
        })
      }
    } catch { /* ignore */ }
  }, [filter, photos, selectedDay, selectedCamera])

  const handleFilterChange = useCallback((next) => {
    setFilter(next)
    setLightboxIndex(null)
  }, [])

  // Lightbox handlers
  const openLightbox = useCallback((index) => setLightboxIndex(index), [])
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
      {/* Header */}
      <header className="gallery-header">
        <h2 className="gallery-title">
          <span className="gallery-title__name">{displayName}</span>
          {!photosLoading && photos.length > 0 && (
            <span className="gallery-title__count">
              {photos.length} photo{photos.length !== 1 ? 's' : ''}
            </span>
          )}
        </h2>
        <div className="header-actions">
          {selectedDay && selectedCamera && !photosLoading && photos.length > 0 && (
            <>
              <button
                className="btn btn-liked"
                onClick={() => api.downloadAzureLiked(selectedDay, selectedCamera)}
                disabled={likedPhotos.length === 0}
                title="Download liked photos as ZIP"
              >
                <HeartIcon />
                Liked ({likedPhotos.length})
              </button>
              <button
                className="btn btn-outline"
                onClick={() => api.downloadAzureCamera(selectedDay, selectedCamera)}
                title={`Download all photos from ${selectedCamera}`}
              >
                <DownloadIcon />
                {selectedCamera}
              </button>
            </>
          )}
          {selectedDay && (
            <button
              className="btn btn-outline"
              onClick={() => api.downloadAzureDay(selectedDay)}
              title={`Download all photos from ${selectedDay}`}
            >
              <DownloadIcon />
              {selectedDay}
            </button>
          )}
          <button
            className="btn btn-outline"
            onClick={api.downloadLikedList}
            title="Download a text file listing all liked photo names"
          >
            <ListIcon />
            Liked List
          </button>
          <button className="btn btn-ghost" onClick={onLogout}>Logout</button>
        </div>
      </header>

      {/* Folder navigation */}
      <div className="azure-nav">
        {loading ? (
          <div className="azure-nav__loading">
            <div className="spinner" style={{ width: 24, height: 24 }} />
            <span>Loading folders…</span>
          </div>
        ) : error ? (
          <div className="azure-nav__error">{error}</div>
        ) : folders.length === 0 ? (
          <div className="azure-nav__empty">No folders found in Azure storage.</div>
        ) : (
          <div className="azure-folders">
            {folders.map(day => (
              <div key={day.name} className="azure-day">
                <button
                  className={`azure-day__btn ${selectedDay === day.name ? 'azure-day__btn--active' : ''}`}
                  onClick={() => handleSelectDay(day.name)}
                >
                  <FolderIcon />
                  {day.name}
                  <span className="azure-day__count">{day.cameras.length} cam{day.cameras.length !== 1 ? 's' : ''}</span>
                  <ChevronIcon open={selectedDay === day.name} />
                </button>

                {selectedDay === day.name && (
                  <div className="azure-cameras">
                    {day.cameras.map(cam => (
                      <button
                        key={cam}
                        className={`azure-cam__btn ${selectedCamera === cam ? 'azure-cam__btn--active' : ''}`}
                        onClick={() => handleSelectCamera(cam)}
                      >
                        <CameraIcon />
                        {cam}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filter tabs — only show when photos are loaded */}
      {!photosLoading && photos.length > 0 && (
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

      {/* Photo grid */}
      <main className="gallery-main">
        {loading ? (
          <div className="photo-grid">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="photo-card photo-card--skeleton" />
            ))}
          </div>
        ) : !selectedDay || !selectedCamera ? (
          <div className="empty-state">
            <FolderIcon large />
            <p>Select a date and camera to view photos.</p>
          </div>
        ) : photosLoading ? (
          <div className="photo-grid">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="photo-card photo-card--skeleton" />
            ))}
          </div>
        ) : visiblePhotos.length === 0 ? (
          filter === 'liked' ? (
            <div className="empty-state">
              <svg className="empty-icon" viewBox="0 0 24 24">
                <path d="M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z"/>
              </svg>
              <p>No liked photos yet.</p>
              <p className="empty-hint">Click the ♥ on any photo to like it.</p>
            </div>
          ) : (
            <div className="empty-state">
              <svg className="empty-icon" viewBox="0 0 24 24">
                <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-1 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>
              </svg>
              <p>No photos in {selectedDay} / {selectedCamera}.</p>
            </div>
          )
        ) : (
          <>
            <div className="azure-breadcrumb">
              {selectedDay} / {selectedCamera}
              <span className="azure-breadcrumb__count">{visiblePhotos.length} photo{visiblePhotos.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="photo-grid">
              {visiblePhotos.map((photo, index) => (
                <AzurePhotoCard
                  key={photo.blobName}
                  photo={photo}
                  onClick={() => openLightbox(index)}
                  onLike={handleLike}
                />
              ))}
            </div>
          </>
        )}
      </main>

      {/* Lightbox */}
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

// Photo card with like button
function AzurePhotoCard({ photo, onClick, onLike }) {
  const [loaded, setLoaded] = useState(false)

  function handleLikeClick(e) {
    e.stopPropagation()
    onLike(photo.blobName)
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
      {!loaded && <div className="photo-card__skeleton-img skeleton" />}
      <img
        src={photo.url}
        alt={photo.filename}
        loading="lazy"
        decoding="async"
        className={`photo-card__img ${loaded ? 'photo-card__img--visible' : ''}`}
        onLoad={() => setLoaded(true)}
      />
      <div className="photo-card__overlay">
        <span className="photo-card__filename">{photo.filename}</span>
      </div>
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

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" style={{ width: 14, height: 14, fill: 'currentColor' }}>
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
    </svg>
  )
}

function FolderIcon({ large }) {
  const size = large ? 64 : 16
  return (
    <svg viewBox="0 0 24 24" style={{ width: size, height: size, fill: large ? 'var(--border)' : 'currentColor', flexShrink: 0 }}>
      <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/>
    </svg>
  )
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" style={{ width: 14, height: 14, fill: 'currentColor', flexShrink: 0 }}>
      <path d="M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z"/>
      <path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/>
    </svg>
  )
}

function ChevronIcon({ open }) {
  return (
    <svg viewBox="0 0 24 24" style={{ width: 16, height: 16, fill: 'currentColor', flexShrink: 0, marginLeft: 'auto', transition: 'transform .2s', transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}>
      <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/>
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

function ListIcon() {
  return (
    <svg viewBox="0 0 24 24" style={{ width: 16, height: 16, fill: 'currentColor' }}>
      <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/>
    </svg>
  )
}
