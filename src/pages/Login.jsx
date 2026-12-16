import { useState } from 'react'
import BrandMark from '../components/BrandMark'
import { supabase } from '../lib/supabase'
import './Login.css'
import Register from './Register'
import { routes } from '../lib/routes'
import { useLocation, useNavigate } from 'react-router-dom'

// Login.jsx — split-panel login screen, Brgy. Ampayon branded

export default function Login({ onLoginAttempt, onLoginComplete }) {
  const location = useLocation()
  const navigate = useNavigate()
  const registrationRole = new URLSearchParams(location.search).get('role') === 'staff'
    ? 'staff'
    : 'resident'

  if (location.pathname === routes.register) {
    return (
      <Register
        requestedRole={registrationRole}
        goBack={() => {
          onLoginComplete?.()
          navigate(routes.login)
        }}
        onRegistrationStart={onLoginAttempt}
        onRegistrationComplete={onLoginComplete}
      />
    )
  }

  return (
    <div className="lp-root">
      <LeftPanel />
      <div className="lp-right">
        <div className="lp-form-box">
          <LoginForm
            onRegisterClick={(role) => {
              navigate(`${routes.register}?role=${role}`)
            }}
            onLoginAttempt={onLoginAttempt}
            onLoginComplete={onLoginComplete}
          />
        </div>
      </div>
    </div>
  )
}

/* Left branding panel ─────────────────────────────────────────────────────── */
function LeftPanel() {
  const categories = [
    { label: 'Roads & Paths', dot: 'd-road' },
    { label: 'Streetlights', dot: 'd-light' },
    { label: 'Garbage', dot: 'd-garbage' },
    { label: 'Water Supply', dot: 'd-water' },
    { label: 'Electricity', dot: 'd-power' },
    { label: 'Drainage', dot: 'd-drainage' },
  ]
  return (
    <div className="lp-left">
      {/* Decorative rings — top right */}
      <div className="lp-rings">
        <div className="lp-ring" />
        <div className="lp-ring" />
        <div className="lp-ring" />
        <div className="lp-ring" />
      </div>
      {/* Decorative rings — bottom left */}
      <div className="lp-rings-bl" />

      <div className="lp-left-inner">
        {/* Logo mark */}
        <div className="lp-logo"><BrandMark /></div>

        {/* App name */}
        <h1 className="lp-brand">BarangayFix</h1>

        {/* Location badge */}
        <div className="lp-loc">
          <span className="lp-loc-dot" />
          Brgy. Ampayon · Butuan City · Agusan del Norte
        </div>

        {/* Tagline */}
        <p className="lp-tagline">
          Your direct line to the barangay. Report infrastructure issues,
          track their progress, and help keep our community safe.
        </p>

        <hr className="lp-panel-divider" />

        {/* What you can report */}
        <p className="lp-report-label">Report categories</p>
        <div className="lp-report-types">
          {categories.map((c) => (
            <div className="lp-rtype" key={c.label}>
              <span className={`lp-rtype-dot ${c.dot}`} />
              {c.label}
            </div>
          ))}
        </div>

        <p className="lp-left-footer">
          For Ampayon residents and authorized barangay officials
        </p>
      </div>
    </div>
  )
}

/* Login form ──────────────────────────────────────────────────────────────── */
function LoginForm({ onRegisterClick, onLoginAttempt, onLoginComplete }) {
  const [roleTab, setRoleTab] = useState('resident') // 'resident' | 'staff' | 'admin'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function selectRole(role) {
    setRoleTab(role)
    setError('')
  }

  async function handleLogin(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    onLoginAttempt?.()

    let completeAttempt = true
    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) {
        setError(authError.message)
        return
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role, verification_status')
        .eq('id', authData.user.id)
        .maybeSingle()

      if (profileError) {
        completeAttempt = await rejectLogin(
          'We could not verify this account type. Please try again.',
        )
        return
      }

      const accountRole = profile?.role || 'resident'

      if (accountRole !== roleTab) {
        const roleNames = { resident: 'Resident', staff: 'Official / Staff', admin: 'Admin' }
        const message = roleTab === 'staff'
          && accountRole === 'resident'
          && profile?.verification_status !== 'approved'
          ? 'Staff applications need administrator approval. Select Resident to check your application status while it is pending.'
          : `This account is registered as ${roleNames[accountRole] || 'another account type'}. Select the matching sign-in option.`
        completeAttempt = await rejectLogin(
          message,
        )
      }
    } catch (loginError) {
      const message = loginError instanceof Error
        ? loginError.message
        : 'An unexpected error occurred while signing in.'
      completeAttempt = await rejectLogin(`Login could not be completed: ${message}`)
    } finally {
      setBusy(false)

      // NEW: Clear the password from React state after the login attempt.
      // This prevents the password from remaining in the input field.
      setPassword('')

      if (completeAttempt) onLoginComplete?.()
    }
  }

  async function rejectLogin(message) {
    try {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) {
        setError(`${message} We could not safely end this session: ${signOutError.message}`)
        return false
      }
    } catch (signOutError) {
      const signOutMessage = signOutError instanceof Error
        ? signOutError.message
        : 'Unknown sign-out error'
      setError(`${message} We could not safely end this session: ${signOutMessage}`)
      return false
    }

    setError(message)
    return true
  }

  return (
    <>
      {/* Role Selection Tabs */}
      <div className="lp-role-tabs">
        <button
          type="button"
          className={`lp-role-tab ${roleTab === 'resident' ? 'active' : ''}`}
          onClick={() => selectRole('resident')}
        >
          <span>Resident</span>
        </button>
        <button
          type="button"
          className={`lp-role-tab ${roleTab === 'staff' ? 'active' : ''}`}
          onClick={() => selectRole('staff')}
        >
          <span>Official / Staff</span>
        </button>
        <button
          type="button"
          className={`lp-role-tab ${roleTab === 'admin' ? 'active' : ''}`}
          onClick={() => selectRole('admin')}
        >
          <span>Admin</span>
        </button>
      </div>

      <div className="lp-form-header">
        <p className="lp-form-eyebrow">
          {roleTab === 'admin'
            ? 'Administrator Access'
            : roleTab === 'staff'
              ? 'Barangay Officials & Staff'
              : 'BarangayFix Resident Portal'}
        </p>
        <h2>
          {roleTab === 'admin'
            ? 'Sign in as Administrator'
            : roleTab === 'staff'
              ? 'Sign in as Barangay Officer'
              : 'Sign in to your account'}
        </h2>
        <p>
          {roleTab === 'admin'
            ? 'Access the verification queue, user management, and dispatch control'
            : roleTab === 'staff'
              ? 'Inspect community reports, post progress updates, and resolve issues'
              : 'Enter your credentials to report and track barangay issues'}
        </p>
      </div>

      {roleTab === 'staff' && (
        <div className="lp-alert lp-alert-info" style={{ marginBottom: 16 }}>
          <span className="lp-alert-icon">i</span>
          <span>Staff access is granted only after an administrator reviews and approves your application. Sign in as Resident while it is pending.</span>
        </div>
      )}

      {error && (
        <div className="lp-alert lp-alert-error">
          <span className="lp-alert-icon">!</span>
          {error}
        </div>
      )}

      <form onSubmit={handleLogin} className="lp-form">
        <div className="lp-field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            className="lp-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={roleTab === 'admin' ? 'admin@email.com' : 'yourname@email.com'}
            required
            autoComplete="email"
          />
        </div>

        <div className="lp-field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            className="lp-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            minLength={6}
            required
            autoComplete="current-password"
          />
        </div>

        <button type="submit" className="lp-btn-primary" disabled={busy}>
          {busy ? 'Signing in…' : `Sign in as ${roleTab === 'admin' ? 'Admin' : roleTab === 'staff' ? 'Officer' : 'Resident'}`}
        </button>
      </form>

      {roleTab !== 'admin' && (
        <>
          <div className="lp-divider"><span>or</span></div>
          <p className="lp-switch-text">
            New to BarangayFix?{' '}
            <button type="button" className="lp-link" onClick={() => onRegisterClick(roleTab)}>
              {roleTab === 'staff' ? 'Apply for an official/staff account' : 'Create a resident account'}
            </button>
          </p>
        </>
      )}

      {roleTab === 'admin' && (
        <p className="lp-switch-text">
          Administrator accounts are created by a trusted project administrator.
        </p>
      )}

      <p className="lp-admin-note">
        Barangay Ampayon · Butuan City · Agusan del Norte
      </p>
    </>
  )
}
