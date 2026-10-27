
import { useState, useEffect } from 'react'
import './App.css'
import { supabase } from './lib/supabase'
import Login from './pages/Login.jsx'

function App() {
  const [count, setCount] = useState(0)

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
                  <use href="/icons.svg#github-icon"></use>
                </svg>
                GitHub
              </a>
            </li>
            <li>
              <a href="https://chat.vite.dev/" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#discord-icon"></use>
                </svg>
                Discord
              </a>
            </li>
            <li>
              <a href="https://x.com/vite_js" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#x-icon"></use>
                </svg>
                X.com
              </a>
            </li>
            <li>
              <a href="https://bsky.app/profile/vite.dev" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#bluesky-icon"></use>
                </svg>
                Bluesky
              </a>
            </li>
          </ul>
        </div>
      </section>

      <div className="ticks"></div>
      <section id="spacer"></section>
    </>
  )
}

export default App
