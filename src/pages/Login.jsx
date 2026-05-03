import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const NU_DOMAIN_REGEX = /@(u\.)?northwestern\.edu$/i

function friendlyError(err) {
  if (!err) return ''
  const code = err.code || ''
  const msg = err.message || String(err)
  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed')) {
    return 'Sign-in was cancelled before it finished.'
  }
  if (code === 'auth/popup-blocked') {
    return "Your browser blocked the sign-in popup. Allow popups for this site, or use the magic-link option below."
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists for this email with a different sign-in method.'
  }
  if (code === 'auth/invalid-action-code' || msg.includes('expired')) {
    return 'This sign-in link has expired or already been used. Request a fresh one.'
  }
  if (code === 'auth/network-request-failed') {
    return "Couldn't reach Firebase. Check your internet connection and try again."
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Wait a minute and try again.'
  }
  // Strip the raw "Firebase: " prefix if present, otherwise return as-is.
  return msg.replace(/^Firebase:\s*/, '')
}

export default function Login() {
  const [email, setEmail] = useState('')
  const [feedback, setFeedback] = useState(null) // { kind: 'success'|'error', text: string }
  const [busy, setBusy] = useState(false)
  const [completingLink, setCompletingLink] = useState(false)
  const { loginWithGoogle, sendLoginLink, loginWithEmailLink, isEmailLink, user } = useAuth()
  const navigate = useNavigate()

  // If already signed in, head to dashboard.
  useEffect(() => {
    if (user) navigate('/dashboard', { replace: true })
  }, [user, navigate])

  // Surface AuthContext's rejection (non-NU email signed in then got booted).
  useEffect(() => {
    try {
      const reason = window.sessionStorage.getItem('authRejection')
      if (reason) {
        setFeedback({ kind: 'error', text: reason })
        window.sessionStorage.removeItem('authRejection')
      }
    } catch {
      /* ignore */
    }
  }, [])

  // Auto-complete sign-in if the user landed here via the magic link.
  useEffect(() => {
    if (!isEmailLink(window.location.href)) return
    const stored = window.localStorage.getItem('emailForSignIn')
    const emailForSignIn = stored || window.prompt('Please confirm your Northwestern email to finish signing in:')
    if (!emailForSignIn) return

    setCompletingLink(true)
    setFeedback(null)
    loginWithEmailLink(emailForSignIn, window.location.href)
      .then(() => {
        window.localStorage.removeItem('emailForSignIn')
        navigate('/dashboard', { replace: true })
      })
      .catch((err) => {
        setFeedback({ kind: 'error', text: friendlyError(err) })
      })
      .finally(() => setCompletingLink(false))
  }, [isEmailLink, loginWithEmailLink, navigate])

  function clearFeedback() {
    setFeedback(null)
  }

  async function handleSendLink(e) {
    e.preventDefault()
    clearFeedback()
    const trimmed = email.trim()
    if (!NU_DOMAIN_REGEX.test(trimmed)) {
      setFeedback({
        kind: 'error',
        text: 'Use a Northwestern email — netid@u.northwestern.edu or name@northwestern.edu.',
      })
      return
    }
    try {
      setBusy(true)
      await sendLoginLink(trimmed)
      window.localStorage.setItem('emailForSignIn', trimmed)
      setFeedback({
        kind: 'success',
        text: `We sent a sign-in link to ${trimmed}. Open it on this device to finish.`,
      })
    } catch (err) {
      setFeedback({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogleLogin() {
    clearFeedback()
    try {
      setBusy(true)
      await loginWithGoogle()
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setFeedback({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  if (completingLink) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-purple-50">
        <div className="bg-white p-10 rounded-2xl shadow-sm border border-purple-100 w-full max-w-sm text-center">
          <h1 className="text-2xl font-extrabold text-gray-800 mb-2">Signing you in…</h1>
          <p className="text-gray-500 text-sm">Confirming your magic link.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-purple-50 px-4">
      <div className="bg-white p-10 rounded-2xl shadow-sm border border-purple-100 space-y-6 w-full max-w-sm text-center">
        <div>
          <h1 className="text-4xl font-extrabold text-gray-800 tracking-tight mb-2">ClassHub</h1>
          <p className="text-gray-500 text-sm font-medium">Log in with your Northwestern email</p>
        </div>

        {feedback && (
          <div
            className={`p-3 text-sm rounded font-medium text-left flex items-start justify-between gap-3 ${
              feedback.kind === 'success'
                ? 'bg-green-50 text-green-700 border border-green-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
            role={feedback.kind === 'error' ? 'alert' : 'status'}
          >
            <span className="flex-1">{feedback.text}</span>
            <button
              onClick={clearFeedback}
              className={`leading-none text-xs font-bold ${
                feedback.kind === 'success' ? 'text-green-600 hover:text-green-800' : 'text-red-600 hover:text-red-800'
              }`}
              aria-label="Dismiss"
            >
              ✕
            </button>
          </div>
        )}

        <form onSubmit={handleSendLink} className="w-full space-y-3">
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              if (feedback?.kind === 'error') clearFeedback()
            }}
            disabled={busy}
            placeholder="netid@u.northwestern.edu"
            autoComplete="email"
            className="w-full bg-purple-50/40 border border-gray-200 rounded-lg px-4 py-3 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 disabled:opacity-60"
            required
          />
          <button
            type="submit"
            disabled={busy || !email.trim()}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 px-4 rounded-xl transition-colors shadow-sm"
          >
            {busy ? 'Sending…' : 'Email me a login link'}
          </button>
        </form>

        <div className="flex items-center justify-center space-x-2 text-xs text-gray-400">
          <span className="h-px bg-gray-200 flex-1" />
          <span>OR</span>
          <span className="h-px bg-gray-200 flex-1" />
        </div>

        <button
          onClick={handleGoogleLogin}
          disabled={busy}
          className="w-full flex items-center justify-center gap-3 bg-white border border-gray-200 hover:bg-gray-50 disabled:opacity-50 text-gray-700 font-semibold py-3 px-4 rounded-xl transition-colors shadow-sm"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          </svg>
          Sign in with Google
        </button>

        <p className="text-xs text-gray-400 leading-relaxed">
          Sign-in is restricted to Northwestern students. Other email domains will be rejected.
        </p>
      </div>
    </div>
  )
}
