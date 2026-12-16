import { useEffect, useState } from 'react'
import { PROFILE_COLUMNS } from '../../lib/profileColumns'
import { supabase } from '../../lib/supabase'

// AllUsers.jsx — admin only
// Searchable, filterable table of all registered users.
// Admin can change roles and verification status inline.

export default function AllUsers() {
  const [profiles, setProfiles] = useState([])
  const [status,   setStatus]   = useState('loading')
  const [errorMsg, setErrorMsg] = useState('')
  const [search,   setSearch]   = useState('')
  const [roleFilter, setRoleFilter] = useState('all')    // 'all' | 'resident' | 'staff' | 'admin'
  const [savingId, setSavingId] = useState(null)

  useEffect(() => { fetchAll() }, [])

  async function fetchAll() {
    setStatus('loading')
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .order('created_at', { ascending: false })

    if (error) { setStatus('error'); setErrorMsg(error.message) }
    else        { setProfiles(data || []); setStatus('ready') }
  }

  async function changeRole(id, newRole) {
    setSavingId(id)
    const { error } = await supabase.rpc('admin_update_profile', {
      target_profile_id: id,
      new_role: newRole,
      new_verification_status: null,
    })
    setSavingId(null)
    if (error) alert('Failed to update role: ' + error.message)
    else setProfiles((prev) => prev.map((p) => p.id === id ? { ...p, role: newRole } : p))
  }

  async function changeStatus(id, newStatus) {
    setSavingId(id)
    const { error } = await supabase.rpc('admin_update_profile', {
      target_profile_id: id,
      new_role: null,
      new_verification_status: newStatus,
    })
    setSavingId(null)
    if (error) alert('Failed to update status: ' + error.message)
    else setProfiles((prev) => prev.map((p) => p.id === id ? { ...p, verification_status: newStatus } : p))
  }

  // Filter + search
  const visible = profiles.filter((p) => {
    const matchRole   = roleFilter === 'all' || p.role === roleFilter
    const q           = search.toLowerCase()
    const matchSearch = !q || p.full_name?.toLowerCase().includes(q) || p.email?.toLowerCase().includes(q) || p.address?.toLowerCase().includes(q)
    return matchRole && matchSearch
  })

  const counts = {
    all:      profiles.length,
    resident: profiles.filter((p) => p.role === 'resident').length,
    staff:    profiles.filter((p) => p.role === 'staff').length,
    admin:    profiles.filter((p) => p.role === 'admin').length,
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>All Registered Users</h2>
          <p>Search, filter, and manage all accounts in BarangayFix.</p>
        </div>
        <button className="button button-outline" onClick={fetchAll}>↻ Refresh</button>
      </div>

      {/* Search + filter bar */}
      <div className="au-toolbar">
        <div className="au-search-wrap">
          <span className="au-search-icon">🔍</span>
          <input
            className="au-search"
            type="text"
            placeholder="Search by name or address…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button className="au-clear" onClick={() => setSearch('')}>✕</button>
          )}
        </div>

        <div className="au-filter-tabs">
          {[['all','All'],['resident','Residents'],['staff','Staff'],['admin','Admins']].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`au-filter-btn ${roleFilter === key ? 'active' : ''}`}
              onClick={() => setRoleFilter(key)}
            >
              {label}
              <span className="au-filter-count">{counts[key]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* States */}
      {status === 'loading' && <p className="loading-state">Loading users…</p>}
      {status === 'error' && (
        <div className="alert-error">
          Could not load users: {errorMsg}
          <button className="alert-link" onClick={fetchAll}>Try again</button>
        </div>
      )}
      {status === 'ready' && visible.length === 0 && (
        <div className="vu-empty">
          <div className="vu-empty-icon">—</div>
          <p>No users match your search.</p>
        </div>
      )}

      {/* Table */}
      {status === 'ready' && visible.length > 0 && (
        <div className="au-table-wrap">
          <table className="au-table">
            <thead>
              <tr>
                <th>Resident</th>
                <th>Address</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className={savingId === p.id ? 'au-row-saving' : ''}>
                  {/* Avatar + name */}
                  <td>
                    <div className="au-identity">
                      {p.avatar_url ? (
                        <img src={p.avatar_url} alt={p.full_name} className="au-avatar" />
                      ) : (
                        <div className="au-avatar au-avatar-ph">
                          {p.full_name?.charAt(0)?.toUpperCase() || '?'}
                        </div>
                      )}
                      <div>
                        <div className="au-name">{p.full_name}</div>
                        {p.email && <div style={{ fontSize: '14px', color: '#4f46e5', fontWeight: 500 }}>{p.email}</div>}
                      </div>
                    </div>
                  </td>

                  {/* Address */}
                  <td className="au-address">{p.address || '—'}</td>

                  {/* Role selector */}
                  <td>
                    <select
                      className={`au-role-select role-${p.role}`}
                      value={p.role}
                      onChange={(e) => changeRole(p.id, e.target.value)}
                      disabled={savingId === p.id}
                    >
                      <option value="resident">Resident</option>
                      <option value="staff" disabled={p.verification_status !== 'approved'}>Staff (requires approval)</option>
                      <option value="admin" disabled={p.verification_status !== 'approved'}>Admin (requires approval)</option>
                    </select>
                  </td>

                  {/* Verification status */}
                  <td>
                    <span className={`vu-status-badge vs-${p.verification_status}`}>
                      {p.verification_status}
                    </span>
                  </td>

                  {/* Date joined */}
                  <td className="au-date">
                    {new Date(p.created_at).toLocaleDateString('en-PH',{year:'numeric',month:'short',day:'numeric'})}
                  </td>

                  {/* Quick approve/reject */}
                  <td>
                    <div className="au-actions">
                      {p.verification_status !== 'approved' && (
                        <button
                          className="au-action-btn au-approve"
                          onClick={() => changeStatus(p.id, 'approved')}
                          disabled={savingId === p.id}
                          title="Approve"
                        >
                          ✓
                        </button>
                      )}
                      {p.verification_status !== 'rejected' && (
                        <button
                          className="au-action-btn au-reject"
                          onClick={() => changeStatus(p.id, 'rejected')}
                          disabled={savingId === p.id}
                          title="Reject"
                        >
                          ✗
                        </button>
                      )}
                      {p.verification_status !== 'pending' && (
                        <button
                          className="au-action-btn au-pending"
                          onClick={() => changeStatus(p.id, 'pending')}
                          disabled={savingId === p.id}
                          title="Set pending"
                        >
                          ⏳
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Count footer */}
      {status === 'ready' && (
        <div className="au-footer">
          Showing <strong>{visible.length}</strong> of <strong>{profiles.length}</strong> users
        </div>
      )}
    </section>
  )
}
