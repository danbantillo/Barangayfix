import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import Login from './pages/Login'

export default function AuthGate({ children }) {
  const [session, setSession] = useState(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return null
  if (!session) return <Login />
  const name = session.user.user_metadata?.full_name || session.user.email
  return (
    <>
      <div style={{ position: 'fixed', bottom: 12, right: 12, zIndex: 10, background: '#fff', padding: '6px 12px', borderRadius: 8, boxShadow: '0 1px 6px #0003', fontSize: 13 }}>
        {name} <button onClick={() => supabase.auth.signOut()}>Log out</button>
      </div>
      {children}
    </>
  )
}
