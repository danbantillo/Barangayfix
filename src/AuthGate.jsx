import { Children, cloneElement, isValidElement, useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import Login from './pages/Login'
import PendingApproval from './pages/PendingApproval'
import AdminApp from './pages/AdminApp'
import IntegrationTest from './pages/IntegrationTest'
import { normalizePathname, routes } from './lib/routes'
import { useLocation, useNavigate } from 'react-router-dom'

export default function AuthGate({ children }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [profile, setProfile] = useState(null)
  const [profileUserId, setProfileUserId] = useState(null)
  const [profileError, setProfileError] = useState('')
  const [loginPending, setLoginPending] = useState(false)
  const pollRef = useRef(null)
  const userId = session?.user?.id

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const loadProfile = useCallback(async () => {
    if (!userId) return null
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, address, avatar_url, proof_url, role, verification_status, requested_role')
      .eq('id', userId)
      .maybeSingle()
    if (error) throw error
    return data
  }, [userId])

  const refreshProfile = useCallback(async () => {
    if (!userId) return

    try {
      const data = await loadProfile()
      setProfile(data)
      setProfileUserId(userId)
      setProfileError('')
    } catch (error) {
      console.error('Could not refresh the signed-in user profile:', error)
      setProfileError('We could not refresh your account status. Please try again.')
    }
  }, [loadProfile, userId])

  useEffect(() => {
    let active = true
    let authEventReceived = false

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      authEventReceived = true
      setSession(nextSession)
      setAuthLoading(false)
      if (!nextSession) {
        setProfile(null)
        setProfileUserId(null)
        setProfileError('')
        stopPolling()
      }
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active || authEventReceived) return
      if (error) {
        console.error('Could not restore the Supabase session:', error)
        setSession(null)
      } else {
        setSession(data.session)
      }
      setAuthLoading(false)
    }).catch((error) => {
      if (!active) return
      console.error('Could not restore the Supabase session:', error)
      setSession(null)
      setAuthLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
      stopPolling()
    }
  }, [stopPolling])

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    loadProfile().then((data) => {
      if (!active) return
      setProfile(data)
      setProfileUserId(userId)
      setProfileError('')
    }).catch((error) => {
      if (!active) return
      console.error('Could not load the signed-in user profile:', error)
      setProfile(null)
      setProfileUserId(userId)
      setProfileError('We could not verify your account. Check your connection and try again.')
    })
    return () => { active = false }
  }, [userId, loadProfile])

  const activeProfile = profileUserId === userId ? profile : undefined

  useEffect(() => {
    const normalizedPath = normalizePathname(location.pathname)
    if (normalizedPath !== location.pathname) {
      navigate(`${normalizedPath}${location.search}${location.hash}`, { replace: true })
      return
    }

    if (authLoading || loginPending) return

    if (!session) {
      if (location.pathname !== routes.login && location.pathname !== routes.register) {
        navigate(routes.login, { replace: true })
      }
      return
    }

    if (profileError || activeProfile === undefined) return

    if (!activeProfile || activeProfile.verification_status !== 'approved') {
      if (location.pathname !== routes.pendingApproval) {
        navigate(routes.pendingApproval, { replace: true })
      }
      return
    }

    const isAdmin = activeProfile.role === 'admin'
    const isStaff = activeProfile.role === 'staff'
    const allowedPaths = isAdmin
      ? [...Object.values(routes.admin), routes.integrationTest]
      : isStaff
        ? [routes.admin.assign, routes.admin.officerTasks, routes.admin.profile, routes.integrationTest]
        : Object.values(routes.resident)
    const defaultPath = isAdmin
      ? routes.admin.dashboard
      : isStaff
        ? routes.admin.officerTasks
        : routes.resident.dashboard

    if (!allowedPaths.includes(location.pathname)) {
      navigate(defaultPath, { replace: true })
    }
  }, [
    activeProfile,
    authLoading,
    location.hash,
    location.pathname,
    location.search,
    loginPending,
    navigate,
    profileError,
    session,
  ])

  useEffect(() => {
    const needsPoll = activeProfile && activeProfile.verification_status !== 'approved'

    if (!needsPoll) return undefined

    const interval = setInterval(refreshProfile, 5000)
    pollRef.current = interval
    return () => {
      clearInterval(interval)
      if (pollRef.current === interval) pollRef.current = null
    }
  }, [activeProfile, refreshProfile])

  if (authLoading) return null

  if (!session || loginPending) {
    return (
      <Login
        onLoginAttempt={() => setLoginPending(true)}
        onLoginComplete={() => setLoginPending(false)}
      />
    )
  }

  if (activeProfile === undefined) return null

  if (profileError) {
    return (
      <main className="page-content">
        <div className="alert-error" role="alert">
          {profileError}
          <button type="button" className="alert-link" onClick={refreshProfile}>Try again</button>
        </div>
      </main>
    )
  }

  if (!activeProfile || activeProfile.verification_status !== 'approved') {
    return (
      <PendingApproval
        user={session.user}
        fullName={activeProfile?.full_name}
        requestedRole={activeProfile?.requested_role}
        proofUrl={activeProfile?.proof_url}
        verificationStatus={activeProfile?.verification_status ?? 'pending'}
        onCheckAgain={refreshProfile}
      />
    )
  }

  if (location.pathname === routes.integrationTest && (activeProfile.role === 'admin' || activeProfile.role === 'staff')) {
    return <IntegrationTest user={session.user} />
  }

  if (activeProfile.role === 'admin' || activeProfile.role === 'staff') {
    return (
      <AdminApp
        user={session.user}
        profile={activeProfile}
        onProfileUpdated={refreshProfile}
      />
    )
  }

  return (
    <>
      {Children.map(children, (child) =>
        isValidElement(child)
          ? cloneElement(child, {
            user: session.user,
            profile: activeProfile,
            onProfileUpdated: refreshProfile,
          })
          : child
      )}
    </>
  )
}
