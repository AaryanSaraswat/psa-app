import { useState, useEffect, useRef } from 'react'
import { api } from '../api'

export default function LoginScreen({ onSuccess }) {
  const [users, setUsers] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [selectedUser, setSelectedUser] = useState(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    api.getUsers()
      .then(setUsers)
      .catch(() => setUsers([]))
      .finally(() => setLoadingUsers(false))
  }, [])

  useEffect(() => {
    if (selectedUser) inputRef.current?.focus()
  }, [selectedUser])

  function selectUser(user) {
    setSelectedUser(user)
    setPassword('')
    setError(false)
  }

  function back() {
    setSelectedUser(null)
    setError(false)
  }

  async function submit(e) {
    e?.preventDefault()
    if (!password) return
    setSubmitting(true)
    setError(false)
    try {
      const data = await api.login(selectedUser.id, password)
      onSuccess(data.displayName)
    } catch {
      setError(true)
      setPassword('')
      inputRef.current?.focus()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <h1 className="app-title">Photo Gallery</h1>
        <p className="subtitle">Select your name to continue</p>

        {/* ── user list ── */}
        {!selectedUser && (
          <div className={`user-list ${loadingUsers ? 'user-list--loading' : ''}`}>
            {loadingUsers
              ? Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="user-btn skeleton" />
                ))
              : users.map(u => (
                  <button key={u.id} className="user-btn" onClick={() => selectUser(u)}>
                    <div className="avatar">{u.displayName.charAt(0).toUpperCase()}</div>
                    <span>{u.displayName}</span>
                  </button>
                ))}
          </div>
        )}

        {/* ── password form ── */}
        {selectedUser && (
          <form className="password-form" onSubmit={submit}>
            <p className="selected-label">
              Logging in as <strong>{selectedUser.displayName}</strong>
            </p>
            <input
              ref={inputRef}
              type="password"
              className={`password-input ${error ? 'password-input--error' : ''}`}
              placeholder="Enter your password"
              value={password}
              onChange={e => { setPassword(e.target.value); setError(false) }}
              disabled={submitting}
              autoComplete="current-password"
            />
            {error && <p className="error-msg">Incorrect password. Try again.</p>}
            <div className="btn-row">
              <button type="button" className="btn btn-ghost" onClick={back} disabled={submitting}>
                Back
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!password || submitting}
              >
                {submitting ? <span className="btn-spinner" /> : 'Login'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
