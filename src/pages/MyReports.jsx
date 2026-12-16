import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// MyReports.jsx
// Shows only the reports that belong to the currently logged-in user.
// Props:
//   user  – the Supabase auth user object (we use user.id to filter)
//   goTo  – navigation function so the "+ New Report" button works

export default function MyReports({ user, goTo, onOpenIssue }) {
  const [reports, setReports] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [errorMsg, setErrorMsg] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingId, setDeletingId] = useState(null)

  const loadMyReports = useCallback(async () => {
    const { data, error } = await supabase
      .from('issues')
      .select('*')
      .eq('user_id', user.id)       // only this user's rows (RLS also enforces this)
      .order('created_at', { ascending: false }) // newest first

    if (error) throw error
    return data || []
  }, [user.id])

  useEffect(() => {
    let active = true
    loadMyReports().then((data) => {
      if (!active) return
      setReports(data)
      setStatus('ready')
    }).catch((error) => {
      if (!active) return
      console.error('Could not load reports:', error)
      setErrorMsg('Could not load your reports. Please try again.')
      setStatus('error')
    })
    return () => { active = false }
  }, [loadMyReports])

  async function fetchMyReports() {
    setStatus('loading')
    setErrorMsg('')
    try {
      setReports(await loadMyReports())
      setStatus('ready')
    } catch (error) {
      console.error('Could not load reports:', error)
      setErrorMsg('Could not load your reports. Please try again.')
      setStatus('error')
    }
  }

  async function deleteReport(report) {
    if (!window.confirm(`Delete "${report.title}"? This action cannot be undone.`)) return

    setDeletingId(report.id)
    setDeleteError('')
    try {
      const { data, error } = await supabase
        .from('issues')
        .delete()
        .eq('id', report.id)
        .eq('user_id', user.id)
        .select('id')
        .maybeSingle()

      if (error) throw error
      if (!data) throw new Error('The report was not found or could not be deleted.')

      setReports((current) => current.filter((item) => item.id !== report.id))
    } catch (error) {
      console.error('Could not delete report:', error)
      setDeleteError('Could not delete this report. Please try again or contact an administrator.')
    } finally {
      setDeletingId(null)
    }
  }


  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>My Reports</h2>
          <p>Issues you have submitted to the barangay.</p>
        </div>
        <button
          className="button button-primary"
          onClick={() => goTo('report')}
        >
          + New Report
        </button>
      </div>

      {/* Loading state */}
      {status === 'loading' && (
        <p className="loading-state">Loading your reports…</p>
      )}

      {/* Error state */}
      {status === 'error' && (
        <div className="alert-error">
          Could not load reports: {errorMsg}
          <button
            type="button"
            className="alert-link"
            onClick={fetchMyReports}
          >
            Try again
          </button>
        </div>
      )}
      {deleteError && <div className="alert-error" role="alert">{deleteError}</div>}

      {/* Empty state – loaded fine but no rows yet */}
      {status === 'ready' && reports.length === 0 && (
        <div className="empty-state">
          <p>You have not submitted any reports yet.</p>
          <button
            className="button button-primary"
            onClick={() => goTo('report')}
          >
            + Submit your first report
          </button>
        </div>
      )}

      {/* Reports list */}
      {status === 'ready' && reports.length > 0 && (
        <ReportCards
          reports={reports}
          onOpenIssue={onOpenIssue}
          onDelete={deleteReport}
          deletingId={deletingId}
        />
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// ReportCards – shows each report as a card with a coloured status badge
// ---------------------------------------------------------------------------
function ReportCards({ reports, onOpenIssue, onDelete, deletingId }) {
  return (
    <div className="report-list">
      {reports.map((report) => (
        <article
          className="report-row report-clickable"
          key={report.id}
          onClick={() => onOpenIssue && onOpenIssue(report)}
        >
          {/* Category icon bubble */}
          <div className="report-symbol">⌖</div>

          {/* Title, description, location */}
          <div className="report-details">
            <h3>{report.title}</h3>
            <p>{report.description}</p>
            <span className="report-location">⌖ {report.location}</span>
          </div>

          {/* Category tag + status badge + date */}
          <div className="report-meta">
            <span className="category-tag">{report.category}</span>
            {/* status class maps: 'Pending' → 'pending', 'In Progress' → 'in-progress', 'Resolved' → 'resolved' */}
            <span className={`status ${report.status.toLowerCase().replace(/\s+/g, '-')}`}>
              {report.status}
            </span>
            <span className="report-date">
              {new Date(report.created_at).toLocaleDateString()}
            </span>
            <span className="report-action-hint">View Updates &amp; Chat →</span>
            <button
              type="button"
              className="button button-outline"
              disabled={deletingId === report.id}
              onClick={(event) => {
                event.stopPropagation()
                onDelete(report)
              }}
            >
              {deletingId === report.id ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </article>
      ))}
    </div>
  )
}
