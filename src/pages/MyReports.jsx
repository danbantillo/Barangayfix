import { useCallback, useEffect, useState } from 'react'
import { deleteMyIssue, fetchMyIssues, updateMyIssue } from '../services/issues'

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
  const [editingReport, setEditingReport] = useState(null)
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    location: '',
    category: 'Road',
  })
  const [editError, setEditError] = useState('')
  const [editSuccess, setEditSuccess] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const loadMyReports = useCallback(async () => {
    const { data, error } = await fetchMyIssues(user.id)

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
      const { data, error } = await deleteMyIssue(report.id, user.id)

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

  function startEditing(report) {
    setEditingReport(report)
    setEditForm({
      title: report.title,
      description: report.description,
      location: report.location,
      category: report.category,
    })
    setEditError('')
    setEditSuccess('')
  }

  function handleEditChange(event) {
    const { name, value } = event.target
    setEditForm((current) => ({ ...current, [name]: value }))
  }

  async function saveEdit(event) {
    event.preventDefault()
    if (!editingReport) return

    setSavingEdit(true)
    setEditError('')
    setEditSuccess('')
    const details = {
      title: editForm.title.trim(),
      description: editForm.description.trim(),
      category: editForm.category,
      location: editForm.location.trim(),
    }

    try {
      const updated = await updateMyIssue(editingReport.id, user.id, details)
      if (!updated) {
        setEditError('This report was not updated. It may no longer be pending. Refresh your reports and try again.')
        return
      }

      setReports((current) =>
        current.map((report) =>
          report.id === editingReport.id ? { ...report, ...details } : report
        )
      )
      setEditingReport(null)
      setEditSuccess('Report updated successfully.')
    } catch (error) {
      console.error('Could not update report:', error)
      setEditError('Could not update this report. It may no longer be pending. Please try again.')
    } finally {
      setSavingEdit(false)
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

      {editSuccess && <div className="alert-success" role="status">{editSuccess}</div>}
      {editingReport && (
        <div className="form-panel">
          <h3>Edit Pending Report</h3>
          {editError && <div className="alert-error" role="alert">{editError}</div>}
          <form className="report-form" onSubmit={saveEdit}>
            <label>
              Issue Title
              <input
                name="title"
                value={editForm.title}
                onChange={handleEditChange}
                minLength={3}
                maxLength={150}
                required
                disabled={savingEdit}
              />
            </label>

            <label>
              Issue Category
              <select
                name="category"
                value={editForm.category}
                onChange={handleEditChange}
                disabled={savingEdit}
              >
                <option>Road</option>
                <option>Streetlight</option>
                <option>Garbage</option>
                <option>Drainage</option>
                <option>Water</option>
                <option>Electricity</option>
                <option>Other</option>
              </select>
            </label>

            <label>
              Location
              <input
                name="location"
                value={editForm.location}
                onChange={handleEditChange}
                required
                disabled={savingEdit}
              />
            </label>

            <label>
              Description
              <textarea
                name="description"
                value={editForm.description}
                onChange={handleEditChange}
                rows={5}
                minLength={5}
                maxLength={2000}
                required
                disabled={savingEdit}
              />
            </label>

            <div className="form-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={() => setEditingReport(null)}
                disabled={savingEdit}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="button button-primary"
                disabled={savingEdit}
              >
                {savingEdit ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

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
          onEdit={startEditing}
          editDisabled={savingEdit}
          deletingId={deletingId}
        />
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// ReportCards – shows each report as a card with a coloured status badge
// ---------------------------------------------------------------------------
function ReportCards({ reports, onOpenIssue, onDelete, onEdit, editDisabled, deletingId }) {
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
            {report.status === 'Pending' && (
              <button
                type="button"
                className="button button-outline"
                disabled={editDisabled || deletingId === report.id}
                onClick={(event) => {
                  event.stopPropagation()
                  onEdit(report)
                }}
              >
                Edit
              </button>
            )}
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
