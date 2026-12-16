import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

// AdminDashboard.jsx — admin overview
// Shows live stats + pending verification count + recent reports.

export default function AdminDashboard({ goTo }) {
  const [stats,  setStats]  = useState({ users: 0, pending: 0, reports: 0, resolved: 0, inprogress: 0 })
  const [recent, setRecent] = useState([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  const loadDashboard = useCallback(async () => {
    const [profRes, issueRes, totalRes, pendingRes, progressRes, resolvedRes] = await Promise.all([
      supabase.from('profiles').select('id, verification_status, role'),
      supabase.from('issues').select('id, title, category, status, location, created_at').order('created_at', { ascending: false }).limit(6),
      supabase.from('issues').select('id', { count: 'exact', head: true }),
      supabase.from('issues').select('id', { count: 'exact', head: true }).eq('status', 'Pending'),
      supabase.from('issues').select('id', { count: 'exact', head: true }).eq('status', 'In Progress'),
      supabase.from('issues').select('id', { count: 'exact', head: true }).eq('status', 'Resolved'),
    ])
    if (profRes.error) throw profRes.error
    if (issueRes.error) throw issueRes.error
    if (totalRes.error) throw totalRes.error
    if (pendingRes.error) throw pendingRes.error
    if (progressRes.error) throw progressRes.error
    if (resolvedRes.error) throw resolvedRes.error
    return {
      profiles: profRes.data,
      issues: issueRes.data,
      counts: {
        total: totalRes.count,
        pending: pendingRes.count,
        inprogress: progressRes.count,
        resolved: resolvedRes.count,
      },
    }
  }, [])

  useEffect(() => {
    let active = true
    loadDashboard().then(({ profiles, issues, counts }) => {
      if (!active) return
      setStats({
        users: profiles.length,
        pending: profiles.filter((profile) => profile.verification_status === 'pending').length,
        reports: counts.total,
        resolved: counts.resolved,
        inprogress: counts.inprogress,
      })
      setRecent(issues)
      setLoading(false)
    }).catch((error) => {
      if (!active) return
      console.error('Could not load admin dashboard:', error)
      setErrorMsg('Could not load dashboard data. Please try again.')
      setLoading(false)
    })
    return () => { active = false }
  }, [loadDashboard])

  async function fetchAll() {
    setLoading(true)
    setErrorMsg('')
    try {
      const { profiles, issues, counts } = await loadDashboard()
      setStats({
        users: profiles.length,
        pending: profiles.filter((profile) => profile.verification_status === 'pending').length,
        reports: counts.total,
        resolved: counts.resolved,
        inprogress: counts.inprogress,
      })
      setRecent(issues)
    } catch (error) {
      console.error('Could not load admin dashboard:', error)
      setErrorMsg('Could not load dashboard data. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="adm-dash">
      {/* Hero banner */}
      <div className="adm-hero">
        <div className="adm-hero-text">
          <div className="adm-hero-eyebrow">Barangay Ampayon · Butuan City · Agusan del Norte</div>
          <h2 className="adm-hero-title">Admin Control Panel</h2>
          <p className="adm-hero-sub">
            Manage accounts, review resident and staff applications, and oversee community reports.
          </p>
        </div>
        <div className="adm-hero-deco" aria-hidden="true">
          <div className="adm-deco-ring" />
          <div className="adm-deco-ring" />
          <div className="adm-deco-ring" />
          <span className="adm-deco-seal">BF</span>
        </div>
      </div>

      {/* Stat cards */}
      <div className="adm-stat-row">
        <StatCard icon="◉" label="User Accounts"    value={stats.users}      color="blue"   loading={loading} />
        <StatCard icon="◷"  label="Pending Review"  value={stats.pending}    color="amber"  loading={loading} badge={stats.pending > 0} />
        <StatCard icon="▤"  label="Total Reports"   value={stats.reports}    color="indigo" loading={loading} />
        <StatCard icon="↻"  label="In Progress"     value={stats.inprogress} color="orange" loading={loading} />
        <StatCard icon="✓"  label="Resolved"        value={stats.resolved}   color="green"  loading={loading} />
      </div>

      {/* Quick actions */}
      <div className="adm-quick-row">
        <button className="adm-quick-card" onClick={() => goTo('verify')}>
          <span className="adq-icon adq-verify">✓</span>
          <div>
            <strong>Review Applications</strong>
            <p>Verify residents and approve official staff applications</p>
          </div>
          {stats.pending > 0 && (
            <span className="adq-badge">{stats.pending} pending</span>
          )}
        </button>
        <button className="adm-quick-card" onClick={() => goTo('users')}>
          <span className="adq-icon adq-users">◉</span>
          <div>
            <strong>Manage Users</strong>
            <p>View resident and staff accounts, change roles, and search accounts</p>
          </div>
        </button>
        <button className="adm-quick-card" onClick={() => goTo('assign')}>
          <span className="adq-icon adq-assign">▤</span>
          <div>
            <strong>Assign Reports</strong>
            <p>Dispatch staff to handle submitted community issues</p>
          </div>
        </button>
      </div>

      {/* Recent reports table */}
      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Recent Community Reports</h2>
            <p>Latest issues submitted by residents</p>
          </div>
          <button className="button button-outline" onClick={() => goTo('assign')}>
            Manage all →
          </button>
        </div>

        {loading && <p className="loading-state">Loading…</p>}
        {!loading && errorMsg && (
          <div className="alert-error">
            {errorMsg}
            <button
              type="button"
              className="alert-link"
              onClick={() => {
                setLoading(true)
                setErrorMsg('')
                fetchAll()
              }}
            >
              Try again
            </button>
          </div>
        )}
        {!loading && !errorMsg && recent.length === 0 && (
          <p className="empty-state">No reports submitted yet.</p>
        )}
        {!loading && !errorMsg && recent.length > 0 && (
          <div className="adm-report-table">
            <div className="adm-rt-head">
              <span>Issue</span>
              <span>Category</span>
              <span>Location</span>
              <span>Status</span>
              <span>Date</span>
            </div>
            {recent.map((r) => (
              <div className="adm-rt-row" key={r.id}>
                <span className="adm-rt-title">{r.title}</span>
                <span><span className="category-tag">{r.category}</span></span>
                <span className="adm-rt-loc">{r.location}</span>
                <span>
                  <span className={`status ${r.status.toLowerCase().replace(/\s+/g,'-')}`}>
                    {r.status}
                  </span>
                </span>
                <span className="adm-rt-date">
                  {new Date(r.created_at).toLocaleDateString('en-PH',{month:'short',day:'numeric'})}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function StatCard({ icon, label, value, color, loading, badge }) {
  return (
    <div className={`adm-stat-card asc-${color}`}>
      <div className="asc-icon">{icon}</div>
      <div className="asc-body">
        <div className={`asc-value ${loading ? 'asc-loading' : ''}`}>
          {loading ? '—' : value}
          {badge && !loading && <span className="asc-alert-dot" />}
        </div>
        <div className="asc-label">{label}</div>
      </div>
    </div>
  )
}
