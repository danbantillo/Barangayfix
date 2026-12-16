import { useEffect, useRef, useState } from 'react'
import { signOut } from '../services/auth'
import { fetchIssueDetails } from '../services/issues'
import BrandMark from '../components/BrandMark'
import AdminDashboard from './admin/AdminDashboard'
import VerifyUsers    from './admin/VerifyUsers'
import AllUsers       from './admin/AllUsers'
import AssignReports  from './admin/AssignReports'
import OfficerAssigned from './admin/OfficerAssigned'
import ProfileSettings from './ProfileSettings'
import NotificationBell from '../components/NotificationBell'
import LogoutConfirmModal from '../components/LogoutConfirmModal'
import IssueDetailsModal from '../components/IssueDetailsModal'
import '../App.css'
import { routes } from '../lib/routes'
import { useLocation, useNavigate } from 'react-router-dom'

// AdminApp.jsx — civic portal for Administrators and Barangay Officials

const pageByPath = Object.fromEntries(
  Object.entries(routes.admin).map(([page, path]) => [path, page]),
)

export default function AdminApp({ user, profile, onProfileUpdated }) {
  const isOfficer = profile?.role === 'staff'
  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email || (isOfficer ? 'Barangay Officer' : 'Admin')

  const location = useLocation()
  const navigate = useNavigate()
  const activePage = pageByPath[location.pathname] || (isOfficer ? 'officerTasks' : 'dashboard')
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

  const adminNav = [
    { id: 'dashboard',    label: 'Dashboard',         icon: '⌂',  section: 'OVERVIEW' },
    { id: 'verify',       label: 'Review Applications', icon: '✓', section: 'APPLICATIONS' },
    { id: 'users',        label: 'All Users',         icon: '◉',  section: null },
    { id: 'assign',       label: 'Assign Reports',    icon: '▤',  section: 'REPORTS' },
    { id: 'officerTasks', label: 'Field Inspections', icon: '⌖',  section: null },
    { id: 'profile',      label: 'My Profile',         icon: '◉',  section: 'ACCOUNT' },
  ]

  const officerNav = [
    { id: 'officerTasks', label: 'My Assigned Tasks', icon: '⌖', section: 'TASKS' },
    { id: 'assign',       label: 'All Reports & Log', icon: '▤', section: 'REPORTS' },
    { id: 'profile',      label: 'My Profile',        icon: '◉',  section: 'ACCOUNT' },
  ]

  const navigation = isOfficer ? officerNav : adminNav

  const pageTitles = {
    dashboard:    'Dashboard',
    verify:       'Review Applications',
    users:        'All Users',
    assign:       'Assign & Community Reports',
    officerTasks: isOfficer ? 'My Assigned Field Tasks' : 'Field Work & Officer Tasks',
    profile:      'My Profile',
  }

  function goTo(page) {
    const path = routes.admin[page]
    if (!path) return
    navigate(path)
    setIsMobileMenuOpen(false)
    window.scrollTo(0, 0)
  }

  async function openIssueById(issueId) {
    const { data } = await fetchIssueDetails(issueId)
    if (data) setSelectedIssue(data)
  }

  return (
    <div className="app-layout">
      {/* ── Sidebar ── */}
      <aside
        id="app-sidebar"
        className={`sidebar ${isMobileMenuOpen ? 'sidebar-open' : ''}`}
        aria-label="Main navigation"
      >
        {/* Brand */}
        <div className="brand">
          <div className="brand-icon admin-brand-icon"><BrandMark /></div>
          <div>
            <h2>BarangayFix</h2>
            <p>{isOfficer ? 'Officer Portal' : 'Admin Panel'}</p>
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

        {/* Navigation */}
        <nav className="navigation" id="main-navigation">
          {navigation.map((item, i) => (
            <div key={item.id}>
              {/* Section label — only when it's the first item of a new section */}
              {item.section && (
                <div className="nav-label" style={{ marginTop: i === 0 ? 0 : 20 }}>
                  {item.section}
                </div>
              )}
              <button
                type="button"
                className={`nav-item ${activePage === item.id ? 'active' : ''}`}
                onClick={() => goTo(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            </div>
          ))}
        </nav>

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* User mode info */}
        <div className="sidebar-footer">
          <div className="sidebar-footer-icon admin-sf-icon">
            {profile?.avatar_url
              ? <img src={profile.avatar_url} alt="" />
              : displayName.charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>{isOfficer ? 'Barangay Staff' : 'Admin Account'}</strong>
            <p style={{ wordBreak: 'break-all', fontSize: 14 }}>{user?.email}</p>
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

      {/* ── Main area ── */}
      <main className="main-content" inert={isMobileMenuOpen}>
        {/* Top bar */}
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
            <div className={`avatar admin-avatar-top ${profile?.avatar_url ? 'avatar-with-photo' : ''}`}>
              {profile?.avatar_url
                ? <img src={profile.avatar_url} alt="" />
                : displayName.charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{displayName}</strong>
              <span className="admin-role-pill">
                {isOfficer ? 'Barangay Officer' : 'Administrator'}
              </span>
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
          {activePage === 'dashboard'    && <AdminDashboard goTo={goTo} />}
          {activePage === 'verify'       && <VerifyUsers />}
          {activePage === 'users'        && <AllUsers />}
          {activePage === 'assign'       && <AssignReports onOpenIssue={setSelectedIssue} />}
          {activePage === 'officerTasks' && (
            <OfficerAssigned
              user={user}
              onOpenIssue={setSelectedIssue}
            />
          )}
          {activePage === 'profile' && (
            <ProfileSettings
              user={user}
              profile={profile}
              onProfileUpdated={onProfileUpdated}
            />
          )}

          <footer className="page-footer">
            BarangayFix · {isOfficer ? 'Barangay Field Officer' : 'Admin Panel'} · Brgy. Ampayon, Butuan City · Agusan del Norte
          </footer>
        </div>
      </main>

      {/* Logout confirmation dialog */}
      <LogoutConfirmModal
        isOpen={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={() => signOut()}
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
            openIssueById(selectedIssue.id)
          }}
        />
      )}
    </div>
  )
}
