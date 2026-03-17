// Thin fetch wrapper — all paths are /api/... and proxied to Express in dev.

async function request(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(json.error || 'Request failed'), { status: res.status })
  return json
}

export const api = {
  me:          ()               => request('/api/me'),
  getUsers:    ()               => request('/api/users'),
  login:       (userId, password) =>
    request('/api/login', { method: 'POST', body: { userId, password } }),
  logout:      ()               => request('/api/logout', { method: 'POST' }),
  getPhotos:   ()               => request('/api/photos'),
  toggleLike:  (filename)       =>
    request(`/api/like/${encodeURIComponent(filename)}`, { method: 'POST' }),
  photoUrl:    (filename)       => `/api/photo/${encodeURIComponent(filename)}`,
  downloadUrl: (filename)       => `/api/download/${encodeURIComponent(filename)}`,
  downloadAll:   ()             => { window.location.href = '/api/download-all' },
  downloadLiked: ()             => { window.location.href = '/api/download-liked' },

  // Azure Blob
  getAzureFolders: ()           => request('/api/azure/folders'),
  getAzurePhotos:  (day, camera) =>
    request(`/api/azure/photos?day=${encodeURIComponent(day)}&camera=${encodeURIComponent(camera)}`),
  toggleAzureLike: (blobName)   =>
    request(`/api/like/${encodeURIComponent(blobName)}`, { method: 'POST' }),
  downloadAzureCamera: (day, camera) => {
    window.location.href = `/api/azure/download?day=${encodeURIComponent(day)}&camera=${encodeURIComponent(camera)}`
  },
  downloadAzureDay: (day) => {
    window.location.href = `/api/azure/download?day=${encodeURIComponent(day)}`
  },
  downloadAzureLiked: (day, camera) => {
    window.location.href = `/api/azure/download-liked?day=${encodeURIComponent(day)}&camera=${encodeURIComponent(camera)}`
  },
  downloadLikedList: () => {
    window.location.href = '/api/liked-list'
  },
}
