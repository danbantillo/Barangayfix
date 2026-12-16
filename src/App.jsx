import { useEffect, useRef, useState } from 'react'
import './App.css'
import BrandMark from './components/BrandMark'
import { supabase } from './lib/supabase'
import ReportIssue from './pages/ReportIssue'
import MyReports from './pages/MyReports'
import CommunityBoard from './pages/CommunityBoard'
import ProfileSettings from './pages/ProfileSettings'
import NotificationBell from './components/NotificationBell'
import LogoutConfirmModal from './components/LogoutConfirmModal'
import IssueDetailsModal from './components/IssueDetailsModal'
import { routes } from './lib/routes'
import { useLocation, useNavigate } from 'react-router-dom'

// App.jsx — main resident shell

const pageByPath = Object.fromEntries(
  Object.entries(routes.resident).map(([page, path]) => [path, page]),
)

function App({ user, profile, onProfileUpdated }) {
  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email || 'Resident'
  const location = useLocation()
  const navigate = useNavigate()
  const activePage = pageByPath[location.pathname] || 'dashboard'
  const [showLogoutModal, setShowLogoutModal] = useState(false)
  const [selectedIssue, setSelectedIssue]     = useState(null)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const mobileMenuButtonRef = useRef(null)
  const mobileMenuCloseRef = useRef(null)

  useEffect(() => {
    if (!isMobileMenuOpen) return undefined

    const previousOverflow = document.body.style.overflow
    const mobileMenuButton = mobileMenuButtonRef.current
    document.body.style.overflow = 'hidden'
    mobileMenuCloseRef.current?.focus()

    function closeMobileMenu(event) {
      if (event.type === 'keydown' && event.key !== 'Escape') return
      if (event.type === 'resize' && window.innerWidth <= 960) return
      setIsMobileMenuOpen(false)
    }

    window.addEventListener('keydown', closeMobileMenu)
    window.addEventListener('resize', closeMobileMenu)
    return () => {
      document.body.style.overflow = previousOverflow
      if (window.innerWidth <= 960) mobileMenuButton?.focus()
      window.removeEventListener('keydown', closeMobileMenu)
      window.removeEventListener('resize', closeMobileMenu)
    }
  }, [isMobileMenuOpen])

  function goTo(page) {
    const path = routes.resident[page]
    if (!path) return
    navigate(path)
    setIsMobileMenuOpen(false)
    window.scrollTo(0, 0)
  }

  async function openIssueById(issueId) {
    const { data } = await supabase.from('issues').select('*').eq('id', issueId).maybeSingle()
    if (data) setSelectedIssue(data)
  }

  const pageTitles = {
    dashboard: 'Dashboard',
    report:    'Report an Issue',
    myReports: 'My Reports',
    community: 'Community Issue Board',
    profile:   'My Profile',
  }

  const navigation = [
    { id: 'dashboard', label: 'Dashboard',           icon: '⌂' },
    { id: 'report',    label: 'Report an Issue',      icon: '+' },
    { id: 'myReports', label: 'My Reports',           icon: '▤' },
    { id: 'community', label: 'Community Issue Board', icon: '☷' },
    { id: 'profile',   label: 'My Profile',            icon: '◉' },
  ]

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside
        id="app-sidebar"
        className={`sidebar ${isMobileMenuOpen ? 'sidebar-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="brand">
          <div className="brand-icon"><BrandMark /></div>
          <div>
            <h2>BarangayFix</h2>
            <p>Community Care</p>
          </div>
          <button
            type="button"
            className="mobile-sidebar-close"
            ref={mobileMenuCloseRef}
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            ×
          </button>
        </div>

        <div className="nav-label">Main menu</div>

        <nav className="navigation" id="main-navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => goTo(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-icon">BF</div>
          <div>
            <strong>Brgy. Ampayon</strong>
            <p>Butuan City · Agusan del Norte</p>
          </div>
        </div>
      </aside>
      {isMobileMenuOpen && (
        <button
          type="button"
          className="mobile-nav-backdrop"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-label="Close navigation menu"
        />
      )}

      {/* Main */}
      <main className="main-content" inert={isMobileMenuOpen}>
        {/* Topbar */}
        <header className="topbar">
          <div className="topbar-title-group">
            <button
              type="button"
              className="mobile-menu-toggle"
              ref={mobileMenuButtonRef}
              onClick={() => setIsMobileMenuOpen((open) => !open)}
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
              aria-controls="app-sidebar"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="topbar-title-copy">
              <h1>{pageTitles[activePage]}</h1>
            </div>
          </div>
          <div className="demo-user">
            <NotificationBell user={user} onSelectIssue={openIssueById} />
            <div className={`avatar ${profile?.avatar_url ? 'avatar-with-photo' : ''}`}>
              {profile?.avatar_url
                ? <img src={profile.avatar_url} alt="" />
                : displayName.charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{displayName}</strong>
              <span>{user?.email}</span>
            </div>
            <button
              type="button"
              className="button button-outline"
              onClick={() => setShowLogoutModal(true)}
            >
              Log out
            </button>
          </div>
        </header>

        {/* Page content */}
        <div className="page-content">
          {activePage === 'dashboard' && <Dashboard goTo={goTo} onOpenIssue={setSelectedIssue} />}
          {activePage === 'report'    && <ReportIssue user={user} goTo={goTo} />}
          {activePage === 'myReports' && <MyReports user={user} goTo={goTo} onOpenIssue={setSelectedIssue} />}
          {activePage === 'community' && <CommunityBoard goTo={goTo} onOpenIssue={setSelectedIssue} />}
          {activePage === 'profile' && (
            <ProfileSettings
              user={user}
              profile={profile}
              onProfileUpdated={onProfileUpdated}
            />
          )}

          <footer className="page-footer">
            BarangayFix · Brgy. Ampayon, Butuan City · Agusan del Norte
          </footer>
        </div>
      </main>

      {/* Logout confirmation dialog */}
      <LogoutConfirmModal
        isOpen={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={() => supabase.auth.signOut()}
      />

      {/* Issue updates & chat modal */}
      {selectedIssue && (
        <IssueDetailsModal
          key={selectedIssue.id}
          issue={selectedIssue}
          currentUser={user}
          currentProfile={profile}
          onClose={() => setSelectedIssue(null)}
          onIssueUpdated={() => {
            // refresh issue data
            openIssueById(selectedIssue.id)
          }}
        />
      )}
    </div>
  )
}

/* Dashboard ─────────────────────────────────────────────────────────────────── */
function Dashboard({ goTo, onOpenIssue }) {
  const [stats, setStats]   = useState({ total: 0, pending: 0, inProgress: 0, resolved: 0 })
  const [recent, setRecent] = useState([])
  const [status, setStatus] = useState('loading')

  useEffect(() => { fetchData() }, [])

  async function fetchData() {
    setStatus('loading')
    const { data, error } = await supabase
      .from('issues')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) { setStatus('error'); return }

    setStats({
      total:      data.length,
      pending:    data.filter((r) => r.status === 'Pending').length,
      inProgress: data.filter((r) => r.status === 'In Progress').length,
      resolved:   data.filter((r) => r.status === 'Resolved').length,
    })
    setRecent(data.slice(0, 5))
    setStatus('ready')
  }

  const loading = status === 'loading'

  return (
    <>
      {/* Welcome banner */}
      <section className="welcome-banner">
        <div className="wb-content">
          <div className="wb-eyebrow">Barangay Ampayon · Butuan City · Agusan del Norte</div>
          <h2>Make our barangay better.</h2>
          <p>
            Report infrastructure problems and help your community stay
            safe, clean, and well-maintained.
          </p>
          <button className="button button-light" onClick={() => goTo('report')}>
            + Report an Issue
          </button>
        </div>
        <div className="wb-deco" aria-hidden="true">
          <div className="wb-ring" />
          <div className="wb-ring" />
          <div className="wb-ring" />
          <div className="wb-deco-pin">⌖</div>
        </div>
      </section>

      {/* Stat cards */}
      <section className="stats-grid">
        <StatCard label="Total Reports"  value={stats.total}      sub="All recorded"   mod="sc-total" loading={loading} />
        <StatCard label="Pending"        value={stats.pending}    sub="Awaiting review" mod="sc-pend"  loading={loading} />
        <StatCard label="In Progress"    value={stats.inProgress} sub="Being addressed" mod="sc-prog"  loading={loading} />
        <StatCard label="Resolved"       value={stats.resolved}   sub="Completed"       mod="sc-done"  loading={loading} />
      </section>

      {/* Recent issues */}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Recent Community Issues</h2>
            <p>Latest reports from residents of Brgy. Ampayon — click any to view progress &amp; updates</p>
          </div>
          <button className="button button-outline" onClick={() => goTo('community')}>
            View all
          </button>
        </div>

        {status === 'loading' && <p className="loading-state">Loading…</p>}
        {status === 'error'   && (
          <div className="alert-error">
            Could not load data.
            <button className="alert-link" onClick={fetchData}>Try again</button>
          </div>
        )}
        {status === 'ready' && recent.length === 0 && (
          <p className="empty-state">No reports yet. Be the first to report an issue.</p>
        )}
        {status === 'ready' && recent.length > 0 && (
          <ReportList reports={recent} onOpenIssue={onOpenIssue} />
        )}
      </section>
    </>
  )
}

/* Stat card helper ──────────────────────────────────────────────────────────── */
function StatCard({ label, value, sub, mod, loading }) {
  return (
    <div className={`stat-card ${mod}`}>
      <div className="sc-label">{label}</div>
      <div className={`sc-num ${loading ? 'sc-loading' : ''}`}>
        {loading ? '—' : value}
      </div>
      <div className="sc-sub">{sub}</div>
    </div>
  )
}

/* Report list (used in Dashboard) ──────────────────────────────────────────── */
function ReportList({ reports, onOpenIssue }) {
  if (!reports.length) return <p className="empty-state">No reports to display.</p>
  return (
    <div className="report-list">
      {reports.map((r) => (
        <article
          className="report-row report-clickable"
          key={r.id}
          onClick={() => onOpenIssue && onOpenIssue(r)}
        >
          <div className="report-symbol">⌖</div>
          <div className="report-details">
            <h3>{r.title}</h3>
            <p>{r.description}</p>
            <span className="report-location">{r.location}</span>
          </div>
          <div className="report-meta">
            <span className="category-tag">{r.category}</span>
            <span className={`status ${r.status.toLowerCase().replace(/\s+/g, '-')}`}>{r.status}</span>
            {r.created_at && (
              <span className="report-date">{new Date(r.created_at).toLocaleDateString()}</span>
            )}
            <span className="report-action-hint">View Updates &amp; Chat →</span>
          </div>
        </article>
      ))}
    </div>
  )
}

export default App
