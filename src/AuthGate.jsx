import { Children, cloneElement, isValidElement, useEffect, useState } from 'react'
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
  return (
    <>
      {Children.map(children, (child) =>
        isValidElement(child) ? cloneElement(child, { user: session.user }) : child
      )}
    </>
  )
}
