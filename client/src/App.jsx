import { useState, useEffect } from 'react'
import { api } from './api'
import LoginScreen from './components/LoginScreen'
import AzureGallery from './components/AzureGallery'

export default function App() {
  // 'loading' | 'login' | 'gallery'
  const [view, setView] = useState('loading')
  const [displayName, setDisplayName] = useState('')

  useEffect(() => {
    api.me()
      .then(data => {
        if (data.loggedIn) {
          setDisplayName(data.displayName)
          setView('gallery')
        } else {
          setView('login')
        }
      })
      .catch(() => setView('login'))
  }, [])

  function handleLoginSuccess(name) {
    setDisplayName(name)
    setView('gallery')
  }

  async function handleLogout() {
    await api.logout().catch(() => {})
    setDisplayName('')
    setView('login')
  }

  if (view === 'loading') {
    return (
      <div className="splash">
        <div className="spinner" />
      </div>
    )
  }

  if (view === 'login') {
    return <LoginScreen onSuccess={handleLoginSuccess} />
  }

  return (
    <AzureGallery
      displayName={displayName}
      onLogout={handleLogout}
    />
  )
}
