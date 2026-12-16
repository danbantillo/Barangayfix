import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

// OfficerAssigned.jsx
// View for Barangay Officials & Staff to see issues specifically assigned to them,
// inspect the community reports, and post progress updates with photos.

export default function OfficerAssigned({ user, onOpenIssue }) {
  const [reports, setReports]   = useState([])
  const [status, setStatus]     = useState('loading')
  const [errorMsg, setErrorMsg] = useState('')
  const [filter, setFilter]     = useState('all')

  const loadAssignedReports = useCallback(async () => {
    const { data, error } = await supabase
      .from('issues')
      .select('*')
      .eq('assigned_to', user.id)
      .order('created_at', { ascending: false })
    if (error) throw error
    return data || []
  }, [user.id])

  useEffect(() => {
    let active = true
    loadAssignedReports().then((data) => {
      if (!active) return
      setReports(data)
      setStatus('ready')
    }).catch((error) => {
      if (!active) return
      console.error('Could not load assigned reports:', error)
      setErrorMsg('Could not load assigned reports. Please try again.')
      setStatus('error')
    })
    return () => { active = false }
  }, [loadAssignedReports])

  async function fetchAssignedReports() {
    setStatus('loading')
    setErrorMsg('')
    try {
      setReports(await loadAssignedReports())
      setStatus('ready')
    } catch (error) {
      console.error('Could not load assigned reports:', error)
      setErrorMsg('Could not load assigned reports. Please try again.')
      setStatus('error')
    }
  }

  const counts = {
    all:        reports.length,
    pending:    reports.filter((r) => r.status === 'Pending').length,
    inprogress: reports.filter((r) => r.status === 'In Progress').length,
    resolved:   reports.filter((r) => r.status === 'Resolved').length,
  }

  const visible = reports.filter((r) => {
    if (filter === 'all') return true
    if (filter === 'pending') return r.status === 'Pending'
    if (filter === 'inprogress') return r.status === 'In Progress'
    if (filter === 'resolved') return r.status === 'Resolved'
    return true
  })

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>My Assigned Community Tasks</h2>
          <p>Barangay issues assigned to you for field inspection, repair, and resolution.</p>
        </div>
        <button className="button button-outline" onClick={fetchAssignedReports}>
          ↻ Refresh
        </button>
      </div>

      {/* Officer Stat summary */}
      <div className="officer-stats-row">
        <div className="officer-stat-pill">
          <span>Total Assigned:</span> <strong>{counts.all}</strong>
        </div>
        <div className="officer-stat-pill pill-warn">
          <span>Awaiting Action:</span> <strong>{counts.pending}</strong>
        </div>
        <div className="officer-stat-pill pill-prog">
          <span>In Progress:</span> <strong>{counts.inprogress}</strong>
        </div>
        <div className="officer-stat-pill pill-done">
          <span>Resolved:</span> <strong>{counts.resolved}</strong>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="admin-tabs" style={{ marginTop: 12 }}>
        {[
          ['all', 'All Tasks', counts.all],
          ['pending', 'Pending Review', counts.pending],
          ['inprogress', 'In Progress', counts.inprogress],
          ['resolved', 'Resolved', counts.resolved],
        ].map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            className={`admin-tab ${filter === key ? 'admin-tab-active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
            <span className="admin-tab-count">{count}</span>
          </button>
        ))}
      </div>

      {/* Loading state */}
      {status === 'loading' && <p className="loading-state">Loading your assigned reports…</p>}

      {/* Error state */}
      {status === 'error' && (
        <div className="alert-error">
          {errorMsg}
          <button className="alert-link" onClick={fetchAssignedReports}>Try again</button>
        </div>
      )}

      {/* Empty state */}
      {status === 'ready' && reports.length === 0 && (
        <div className="vu-empty">
          <div className="vu-empty-icon">—</div>
          <p><strong>You currently have no assigned reports.</strong></p>
          <small>When the Barangay Administrator dispatches an issue to you, it will appear here.</small>
        </div>
      )}

      {status === 'ready' && reports.length > 0 && visible.length === 0 && (
        <p className="empty-state">No reports match this status filter.</p>
      )}

      {/* Assigned Task Cards */}
      {status === 'ready' && visible.length > 0 && (
        <div className="report-list">
          {visible.map((r) => (
            <article
              className="report-row report-clickable officer-task-card"
              key={r.id}
              onClick={() => onOpenIssue && onOpenIssue(r)}
            >
              <div className="report-symbol">⌖</div>
              <div className="report-details">
                <h3>{r.title}</h3>
                <p>{r.description}</p>
                <span className="report-location">📍 {r.location}</span>
              </div>
              <div className="report-meta">
                <span className="category-tag">{r.category}</span>
                <span className={`status ${r.status.toLowerCase().replace(/\s+/g, '-')}`}>
                  {r.status}
                </span>
                <span className="report-date">
                  {new Date(r.created_at).toLocaleDateString()}
                </span>
                <button
                  type="button"
                  className="button button-primary officer-update-btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (onOpenIssue) onOpenIssue(r)
                  }}
                >
                  💬 Update &amp; Add Photo
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
