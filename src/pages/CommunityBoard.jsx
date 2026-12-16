import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// CommunityBoard.jsx
// Shows ALL reports from all residents, with filter controls.
// Props:
//   goTo – navigation function so the "+ Report an Issue" button works

export default function CommunityBoard({ goTo, onOpenIssue }) {
  const [reports, setReports] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [errorMsg, setErrorMsg] = useState('')

  // Filter state
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')

  const loadAllReports = useCallback(async () => {
    const { data, error } = await supabase
      .from('issues')
      .select('*')
      .order('created_at', { ascending: false }) // newest first

    if (error) throw error
    return data || []
  }, [])

  useEffect(() => {
    let active = true
    loadAllReports().then((data) => {
      if (!active) return
      setReports(data)
      setStatus('ready')
    }).catch((error) => {
      if (!active) return
      console.error('Could not load community reports:', error)
      setErrorMsg('Could not load reports. Please try again.')
      setStatus('error')
    })
    return () => { active = false }
  }, [loadAllReports])

  async function fetchAllReports() {
    setStatus('loading')
    setErrorMsg('')
    try {
      setReports(await loadAllReports())
      setStatus('ready')
    } catch (error) {
      console.error('Could not load community reports:', error)
      setErrorMsg('Could not load reports. Please try again.')
      setStatus('error')
    }
  }

  // Apply all three filters (search text, status, category) in the browser
  // so we avoid extra round-trips for simple filtering
  const visibleReports = reports.filter((report) => {
    // Text search across title, description, and location
    const matchesSearch = [report.title, report.description, report.location, report.category]
      .join(' ')
      .toLowerCase()
      .includes(search.toLowerCase())

    const matchesStatus =
      statusFilter === 'All' || report.status === statusFilter

    const matchesCategory =
      categoryFilter === 'All' || report.category === categoryFilter

    return matchesSearch && matchesStatus && matchesCategory
  })

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Community Issue Board</h2>
          <p>Browse all barangay issues reported by residents.</p>
        </div>
        <button
          className="button button-primary"
          onClick={() => goTo('report')}
        >
          + Report an Issue
        </button>
      </div>

      {/* Filter controls – search box + status dropdown + category dropdown */}
      <div className="filters">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search reports or locations…"
          aria-label="Search reports"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option>All</option>
          <option>Pending</option>
          <option>In Progress</option>
          <option>Resolved</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
        >
          <option>All</option>
          <option>Road</option>
          <option>Streetlight</option>
          <option>Garbage</option>
          <option>Drainage</option>
          <option>Water</option>
          <option>Electricity</option>
          <option>Other</option>
        </select>
      </div>

      {/* Loading state */}
      {status === 'loading' && (
        <p className="loading-state">Loading community reports…</p>
      )}

      {/* Error state */}
      {status === 'error' && (
        <div className="alert-error">
          {errorMsg}
          <button type="button" className="alert-link" onClick={fetchAllReports}>
            Try again
          </button>
        </div>
      )}

      {/* Empty state after filtering */}
      {status === 'ready' && reports.length === 0 && (
        <p className="empty-state">No reports have been submitted yet. Be the first!</p>
      )}

      {/* No results after filtering */}
      {status === 'ready' && reports.length > 0 && visibleReports.length === 0 && (
        <p className="empty-state">No reports match your search or filters.</p>
      )}

      {/* Reports list */}
      {status === 'ready' && visibleReports.length > 0 && (
        <div className="report-list">
          {visibleReports.map((report) => (
            <article
              className="report-row report-clickable"
              key={report.id}
              onClick={() => onOpenIssue && onOpenIssue(report)}
            >
              <div className="report-symbol">⌖</div>
              <div className="report-details">
                <h3>{report.title}</h3>
                <p>{report.description}</p>
                <span className="report-location">⌖ {report.location}</span>
              </div>
              <div className="report-meta">
                <span className="category-tag">{report.category}</span>
                <span className={`status ${report.status.toLowerCase().replace(/\s+/g, '-')}`}>
                  {report.status}
                </span>
                <span className="report-date">
                  {new Date(report.created_at).toLocaleDateString()}
                </span>
                <span className="report-action-hint">View Updates &amp; Chat →</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
