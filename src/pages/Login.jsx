import './Login.css'
import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [mode, setMode] = useState('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    const { data, error } = mode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
    setBusy(false)
    if (error) return setMsg(error.message)
    // With "Confirm email" on, sign up returns no session until the link is clicked.
    if (mode === 'signup' && !data.session) setMsg('Check your email to confirm your account, then log in.')
  }

  return (
    <main className="page auth">
      <div className="auth-badge">B</div>
      <h1>BarangayFix</h1>
      <p>Report and track local issues in our barangay.</p>
      <form onSubmit={submit}>
        <h2>{mode === 'login' ? 'Log in' : 'Sign up'}</h2>
        {mode === 'signup' && (
          <label>Full name<input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></label>
        )}
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <button disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create account'}</button>
        {msg && <p role="alert">{msg}</p>}
      </form>
      <button className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMsg('') }}>
        {mode === 'login' ? 'No account yet? Sign up' : 'Already have an account? Log in'}
      </button>
    </main>
  )
}
