
import { useState, useEffect } from 'react'
import './App.css'
import { supabase } from './lib/supabase'
import Login from './pages/Login.jsx'

const initialReports = [
  {
    id: 1,
    title: 'Damaged Road',
    description: 'A road needs repair near the community center.',
    location: 'Community Center',
    category: 'Road',
    status: 'Pending',
  },
  {
    id: 2,
    title: 'Broken Streetlight',
    description: 'The streetlight is not working at night.',
    location: 'Main Street',
    category: 'Streetlight',
    status: 'In Progress',
  },
  {
    id: 3,
    title: 'Garbage Collection',
    description: 'Garbage collection is needed in the area.',
    location: 'Purok 2',
    category: 'Garbage',
    status: 'Resolved',
  },
]

function App() {
  const [user, setUser] = useState(null);
const [loading, setLoading] = useState(true);
const [activePage, setActivePage] = useState('dashboard')
  const [reports, setReports] = useState(initialReports)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [form, setForm] = useState({
    title: '',
    description: '',
    location: '',
    category: 'Road',
  })
  const [message, setMessage] = useState('')

  const goTo = (page) => {
    setActivePage(page)
    setMessage('')
  }

  // Supabase auth initialization
  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const updateForm = (event) => {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  const submitReport = (event) => {
    event.preventDefault()

    const newReport = {
      id: Date.now(),
      ...form,
      status: 'Pending',
    }

    setReports((previous) => [newReport, ...previous])
    setForm({
      title: '',
      description: '',
      location: '',
      category: 'Road',
    })
    setMessage('Demo report added successfully!')
  }

  const visibleReports = reports.filter((report) => {
    const matchesSearch = [
      report.title,
      report.description,
      report.location,
      report.category,
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.toLowerCase())

    const matchesStatus =
      statusFilter === 'All' || report.status === statusFilter

    return matchesSearch && matchesStatus
  })

  const pageTitles = {
    dashboard: 'Dashboard',
    report: 'Report an Issue',
    myReports: 'My Reports',
    community: 'Community Issue Board',
  }

  const navigation = [
    { id: 'dashboard', label: 'Dashboard', icon: '⌂' },
    { id: 'report', label: 'Report an Issue', icon: '+' },
    { id: 'myReports', label: 'My Reports', icon: '▤' },
    { id: 'community', label: 'Community Issue Board', icon: '☷' },
  ]

  const statusClass = (status) =>
    status.toLowerCase().replace(/\s+/g, '-')

  if (loading) {
  return (
    <div className="page auth">
      <p>Loading…</p>
    </div>
  );
}
if (!user) {
  return <Login />;
}
return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">B</div>
          <div>
            <h2>BarangayFix</h2>
            <p>Community Care</p>
          </div>
        </div>

        <div className="nav-label">MAIN MENU</div>

        <nav className="navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${
                activePage === item.id ? 'active' : ''
              }`}
              onClick={() => goTo(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-icon">i</div>
          <div>
            <strong>BarangayFix</strong>
            <p>Local issues, shared solutions.</p>
{user && (
  <button className="link" onClick={() => supabase.auth.signOut()}>
    Logout
  </button>
)}
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="breadcrumb">BarangayFix / {pageTitles[activePage]}</p>
            <h1>{pageTitles[activePage]}</h1>
          </div>
          <div className="demo-user">
            <div className="avatar">R</div>
            <div>
              <strong>{user?.email || 'Resident'}</strong>
              <span>{user ? user.email : 'Not signed in'}</span>
            </div>
          </div>
        </header>

        <div className="page-content">
          {activePage === 'dashboard' && (
            <>
              <section className="welcome-banner">
                <div>
                  <span className="eyebrow">YOUR COMMUNITY MATTERS</span>
                  <h2>Let's make our barangay better.</h2>
                  <p>
                    Report local problems and help your community stay safe,
                    clean, and well-maintained.
                  </p>
                  <button
                    className="button button-light"
                    onClick={() => goTo('report')}
                  >
                    + Report an Issue
                  </button>
                </div>
                <div className="welcome-art" aria-hidden="true">
                  <div className="art-circle">⌂</div>
                  <span className="art-spark spark-one">✦</span>
                  <span className="art-spark spark-two">✦</span>
                </div>
              </section>

              <section className="stats-grid">
                <div className="stat-card">
                  <div className="stat-icon purple">▤</div>
                  <p>Total Reports</p>
                  <h3>{reports.length}</h3>
                  <span>All recorded demo reports</span>
                </div>
                <div className="stat-card">
                  <div className="stat-icon orange">◷</div>
                  <p>Pending</p>
                  <h3>
                    {reports.filter((r) => r.status === 'Pending').length}
                  </h3>
                  <span>Awaiting review</span>
                </div>
                <div className="stat-card">
                  <div className="stat-icon blue">↻</div>
                  <p>In Progress</p>
                  <h3>
                    {reports.filter((r) => r.status === 'In Progress').length}
                  </h3>
                  <span>Being addressed</span>
                </div>
                <div className="stat-card">
                  <div className="stat-icon green">✓</div>
                  <p>Resolved</p>
                  <h3>
                    {reports.filter((r) => r.status === 'Resolved').length}
                  </h3>
                  <span>Marked as resolved</span>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Recent Community Issues</h2>
                    <p>A quick look at recently listed reports.</p>
                  </div>
                  <button
                    className="button button-outline"
                    onClick={() => goTo('community')}
                  >
                    View all
                  </button>
                </div>

                <ReportList reports={reports.slice(0, 3)} />
              </section>
            </>
          )}

          {activePage === 'report' && (
            <section className="panel form-panel">
              <div className="panel-heading">
                <div>
                  <h2>Submit a Community Issue</h2>
                  <p>
                    Provide details so the issue can be identified and reviewed.
                  </p>
                </div>
              </div>

              <div className="notice">
                Demo mode: submissions are stored in browser memory only.
              </div>

              <form onSubmit={submitReport} className="report-form">
                <label>
                  Issue Title
                  <input
                    name="title"
                    value={form.title}
                    onChange={updateForm}
                    placeholder="e.g. Damaged road near the school"
                    maxLength={150}
                    required
                  />
                </label>

                <label>
                  Issue Category
                  <select
                    name="category"
                    value={form.category}
                    onChange={updateForm}
                  >
                    <option>Road</option>
                    <option>Streetlight</option>
                    <option>Garbage</option>
                    <option>Drainage</option>
                    <option>Other</option>
                  </select>
                </label>

                <label>
                  Location
                  <input
                    name="location"
                    value={form.location}
                    onChange={updateForm}
                    placeholder="Street, purok, or nearby landmark"
                    required
                  />
                </label>

                <label>
                  Description
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={updateForm}
                    placeholder="Describe the issue and why it needs attention."
                    rows={5}
                    required
                  />
                </label>

                <div className="form-actions">
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => {
                      setForm({
                        title: '',
                        description: '',
                        location: '',
                        category: 'Road',
                      })
                      setMessage('')
                    }}
                  >
                    Clear Form
                  </button>
                  <button type="submit" className="button button-primary">
                    Submit Demo Report
                  </button>
                </div>
              </form>

              {message && <p className="success-message">{message}</p>}
            </section>
          )}

          {activePage === 'myReports' && (
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>My Reports</h2>
                  <p>
                    Sample reports for demonstrating report tracking.
                  </p>
                </div>
                <button
                  className="button button-primary"
                  onClick={() => goTo('report')}
                >
                  + New Report
                </button>
              </div>

              <div className="notice">
                This checkpoint uses sample data. Reports are not yet linked
                to authenticated residents.
              </div>
              <ReportList reports={reports} />
            </section>
          )}

          {activePage === 'community' && (
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Community Issue Board</h2>
                  <p>Browse the issues listed in this demo.</p>
                </div>
                <button
                  className="button button-primary"
                  onClick={() => goTo('report')}
                >
                  + Report an Issue
                </button>
              </div>

              <div className="filters">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search reports or locations..."
                  aria-label="Search reports"
                />
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  aria-label="Filter by status"
                >
                  <option>All</option>
                  <option>Pending</option>
                  <option>In Progress</option>
                  <option>Resolved</option>
                </select>
              </div>

              <ReportList reports={visibleReports} />
              {visibleReports.length === 0 && (
                <p className="empty-state">No matching reports found.</p>
              )}
            </section>
          )}

          <footer className="page-footer">
            BarangayFix · IT 109 Final Project · Skeleton Demo
          </footer>
        </div>
      </main>
    </div>
  )
}

function ReportList({ reports }) {
  if (reports.length === 0) {
    return <p className="empty-state">No reports to display.</p>
  }

  return (
    <div className="report-list">
      {reports.map((report) => (
        <article className="report-row" key={report.id}>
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
          </div>
        </article>
      ))}
    </div>
  )
}

export default App
