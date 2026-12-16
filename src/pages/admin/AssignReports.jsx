import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

// AssignReports.jsx — admin only
// Lists all community reports. Admin can assign a staff/officer,
// change the status, and filter by status tab.

const STATUS_OPTS = ['Pending', 'In Progress', 'Resolved']

export default function AssignReports({ onOpenIssue }) {
  const [reports,  setReports]  = useState([])
  const [staff,    setStaff]    = useState([])
  const [status,   setStatus]   = useState('loading')
  const [errorMsg, setErrorMsg] = useState('')
  const [actionError, setActionError] = useState('')
  const [savingId, setSavingId] = useState(null)
  const [tab,      setTab]      = useState('all')   // 'all' | 'Pending' | 'In Progress' | 'Resolved'
  const [search,   setSearch]   = useState('')

  useEffect(() => { fetchData() }, [])

  async function fetchData() {
    setStatus('loading')
    const [rRes, sRes] = await Promise.all([
      supabase.from('issues')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase.from('staff_directory')
        .select('id, full_name, role'),
    ])

    if (rRes.error || sRes.error) {
      setStatus('error')
      setErrorMsg(rRes.error?.message || sRes.error?.message)
      return
    }
    setReports(rRes.data)
    setStaff(sRes.data)
    setStatus('ready')
  }

  async function assign(reportId, staffId) {
    setActionError('')
    setSavingId(reportId)
    const newStatus = staffId ? 'In Progress' : 'Pending'
    const { error } = await supabase.rpc('admin_assign_issue', {
      target_issue_id: reportId,
      target_staff_id: staffId || null,
      new_status: newStatus,
    })

    setSavingId(null)
    if (error) {
      console.error('Could not assign report:', error)
      setActionError('Could not assign this report. Please try again or contact the system administrator.')
    } else {
      const found = reports.find((x) => x.id === reportId)
      const staffObj = staff.find((s) => s.id === staffId)
      const notifs = []

      // 1. Notify the assigned officer
      if (staffId) {
        notifs.push({
          user_id: staffId,
          title: 'New Barangay Report Assigned',
          message: `You have been assigned to inspect and handle: "${found?.title || 'Community Issue'}"`,
          issue_id: reportId,
        })
      }

      // 2. Notify the resident who reported the issue
      if (found?.user_id) {
        notifs.push({
          user_id: found.user_id,
          title: staffId ? 'Officer Assigned to Your Report' : 'Report Update',
          message: staffId
            ? `Barangay Officer ${staffObj?.full_name || 'Staff'} has been assigned to inspect and address "${found.title}".`
            : `Your report "${found.title}" status was updated.`,
          issue_id: reportId,
        })
      }

      if (notifs.length > 0) {
        try {
          const results = await Promise.all(notifs.map((notification) =>
            supabase.rpc('create_issue_notification', {
              target_user_id: notification.user_id,
              notification_title: notification.title,
              notification_message: notification.message,
              target_issue_id: notification.issue_id,
            })
          ))
          const error = results.find((result) => result.error)?.error
          if (error) throw error
        } catch (error) {
          console.error('Assignment saved, but notifications could not be sent:', error)
          setActionError('Assignment saved, but its notifications could not be sent.')
        }
      }

      setReports((prev) =>
        prev.map((r) => r.id === reportId
          ? { ...r, assigned_to: staffId || null, status: newStatus }
          : r
        )
      )
    }
  }

  async function updateStatus(reportId, newStatus) {
    setActionError('')
    setSavingId(reportId)
    const { error } = await supabase.from('issues')
      .update({ status: newStatus })
      .eq('id', reportId)

    setSavingId(null)
    if (error) {
      console.error('Could not update report status:', error)
      setActionError('Could not update this report. Please try again.')
    } else {
      setReports((prev) =>
        prev.map((r) => r.id === reportId ? { ...r, status: newStatus } : r)
      )
    }
  }

  // Count per tab
  const counts = {
    all:          reports.length,
    'Pending':    reports.filter((r) => r.status === 'Pending').length,
    'In Progress':reports.filter((r) => r.status === 'In Progress').length,
    'Resolved':   reports.filter((r) => r.status === 'Resolved').length,
  }

  const visible = reports.filter((r) => {
    const matchTab    = tab === 'all' || r.status === tab
    const q           = search.toLowerCase()
    const matchSearch = !q || r.title?.toLowerCase().includes(q) || r.location?.toLowerCase().includes(q) || r.category?.toLowerCase().includes(q)
    return matchTab && matchSearch
  })

  const staffById = Object.fromEntries(staff.map((s) => [s.id, s.full_name]))

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Assign Reports to Officers</h2>
          <p>Dispatch a barangay officer or staff member to each reported issue.</p>
        </div>
        <button className="button button-outline" onClick={fetchData}>↻ Refresh</button>
      </div>

      {/* Staff warning */}
      {status === 'ready' && staff.length === 0 && (
        <div className="ar-no-staff">
          <span>⚠️</span>
          <div>
            <strong>No staff accounts yet.</strong>
            <p>Go to <em>Manage Users</em> and promote a resident to "Staff" to enable assignment.</p>
          </div>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="ar-toolbar">
        <div className="au-search-wrap">
          <span className="au-search-icon">🔍</span>
          <input
            className="au-search"
            type="text"
            placeholder="Search reports…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && <button className="au-clear" onClick={() => setSearch('')}>✕</button>}
        </div>

        <div className="au-filter-tabs">
          {[['all','All'],['Pending','Pending'],['In Progress','In Progress'],['Resolved','Resolved']].map(([key, label]) => (
            <button
              key={key}
              className={`au-filter-btn ${tab === key ? 'active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
              <span className="au-filter-count">{counts[key]}</span>
            </button>
          ))}
        </div>
      </div>

      {actionError && <div className="alert-error" role="alert">{actionError}</div>}

      {/* States */}
      {status === 'loading' && <p className="loading-state">Loading reports…</p>}
      {status === 'error' && (
        <div className="alert-error">
          Could not load data: {errorMsg}
          <button className="alert-link" onClick={fetchData}>Try again</button>
        </div>
      )}
      {status === 'ready' && visible.length === 0 && (
        <div className="vu-empty">
          <div className="vu-empty-icon">📋</div>
          <p>No reports in this category.</p>
        </div>
      )}

      {/* Report cards */}
      {status === 'ready' && visible.length > 0 && (
        <div className="ar-grid">
          {visible.map((r) => {
            const assignedName = r.assigned_to ? staffById[r.assigned_to] : null
            return (
              <div className="ar-card" key={r.id}>
                {/* Top row: title + status */}
                <div className="ar-card-top">
                  <div className="ar-card-left">
                    <div className="ar-category-dot" data-cat={r.category} />
                    <div>
                      <h3 className="ar-title">{r.title}</h3>
                      <p className="ar-desc">{r.description}</p>
                      <div className="ar-meta-row">
                        <span className="category-tag">{r.category}</span>
                        <span className="report-location">📍 {r.location}</span>
                        <span className="adm-rt-date">
                          {new Date(r.created_at).toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'})}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="ar-card-right">
                    {/* Status select */}
                    <select
                      className={`ar-status-select ars-${r.status.toLowerCase().replace(/\s+/g,'-')}`}
                      value={r.status}
                      onChange={(e) => updateStatus(r.id, e.target.value)}
                      disabled={savingId === r.id}
                    >
                      {STATUS_OPTS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                {/* Assign row */}
                <div className="ar-assign-row">
                  <div className="ar-assign-label">
                    <span>Assigned officer:</span>
                  </div>

                  {assignedName && (
                    <span className="ar-officer-pill">
                      <span className="ar-officer-av">{assignedName.charAt(0)}</span>
                      {assignedName}
                    </span>
                  )}

                  <select
                    className="ar-assign-select"
                    value={r.assigned_to || ''}
                    onChange={(e) => assign(r.id, e.target.value)}
                    disabled={savingId === r.id}
                  >
                    <option value="">— Unassigned —</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.role})
                      </option>
                    ))}
                  </select>

                  {savingId === r.id && <span className="ar-saving">Saving…</span>}

                  {onOpenIssue && (
                    <button
                      type="button"
                      className="button button-outline ar-open-btn"
                      onClick={() => onOpenIssue(r)}
                      title="View discussion, progress photos & official updates"
                    >
                      💬 Timeline &amp; Photos
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Count */}
      {status === 'ready' && (
        <div className="au-footer">
          Showing <strong>{visible.length}</strong> of <strong>{reports.length}</strong> reports
        </div>
      )}
    </section>
  )
}
