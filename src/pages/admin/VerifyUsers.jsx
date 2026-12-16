import { useEffect, useState } from 'react'
import { PROFILE_COLUMNS } from '../../lib/profileColumns'
import { fetchAllProfiles } from '../../services/profiles'
import { deleteRejectedApplicant, updateProfile } from '../../services/admin'
import { createSignedUrl, listFiles, removeFiles } from '../../services/storage'

function getOwnedAvatarPath(profile) {
  if (!profile.avatar_url) return null

  const avatarUrl = new URL(profile.avatar_url)
  const supabaseUrl = new URL(import.meta.env.VITE_SUPABASE_URL)
  const prefix = `${supabaseUrl.pathname.replace(/\/$/, '')}/storage/v1/object/public/avatars/`
  if (avatarUrl.origin !== supabaseUrl.origin || !avatarUrl.pathname.startsWith(prefix)) return null

  const path = decodeURIComponent(avatarUrl.pathname.slice(prefix.length))
  if (!path.startsWith(`${profile.id}/`)) {
    throw new Error('Avatar path does not belong to this applicant.')
  }
  return path
}

// VerifyUsers.jsx  —  Admin only
// Shows all resident profiles with their photo, address, and proof document.
// Admin can Approve / Reject each one, and view the proof image in-panel.

export default function VerifyUsers() {
  const [profiles,  setProfiles]  = useState([])
  const [status,    setStatus]    = useState('loading')   // 'loading' | 'ready' | 'error'
  const [errorMsg,  setErrorMsg]  = useState('')
  const [tab,       setTab]       = useState('pending')   // 'pending' | 'approved' | 'rejected'
  const [proofModal, setProofModal] = useState(null)      // { name, url } | null
  const [proofBusy, setProofBusy]   = useState(null)      // profile id being loaded
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  useEffect(() => { fetchProfiles() }, [])

  // ── Fetch ALL profiles (admin policy allows this after migration 005) ────────
  async function fetchProfiles() {
    setStatus('loading')
    const { data, error } = await fetchAllProfiles(PROFILE_COLUMNS)

    if (error) {
      setStatus('error')
      console.error('Could not load profiles:', error)
      setErrorMsg('Something went wrong')
    } else {
      setProfiles(data || [])
      setStatus('ready')
    }
  }

  // ── Approve / reject ─────────────────────────────────────────────────────────
  async function setVerification(profileId, newStatus) {
    const application = profiles.find((profile) => profile.id === profileId)
    const approvedRole = newStatus === 'approved' && application?.requested_role === 'staff'
      ? 'staff'
      : null
    const roleToSave = newStatus === 'approved' ? approvedRole : 'resident'
    setSaving(true)
    try {
      const { error } = await updateProfile(profileId, roleToSave, newStatus)

      if (error) {
        console.error('Profile verification update failed:', error)
        alert('Something went wrong')
      } else {
        setProfiles((prev) =>
          prev.map((p) => p.id === profileId
            ? {
                ...p,
                role: newStatus === 'approved' ? (approvedRole || p.role) : 'resident',
                verification_status: newStatus,
              }
            : p)
        )
      }
    } finally {
      setSaving(false)
    }
  }

  // ── Change role (resident / staff / admin) ───────────────────────────────────
  async function setRole(profileId, newRole) {
    setSaving(true)
    try {
      const { error } = await updateProfile(profileId, newRole, null)

      if (error) {
        console.error('Profile role update failed:', error)
        alert('Something went wrong')
      } else {
        setProfiles((prev) =>
          prev.map((p) => p.id === profileId ? { ...p, role: newRole } : p)
        )
      }
    } finally {
      setSaving(false)
    }
  }

  async function deleteApplicant(profile) {
    if (!window.confirm(`Permanently delete ${profile.full_name || profile.email} and their uploaded documents? This cannot be undone.`)) return
    setDeletingId(profile.id)
    try {
      const { data: proofFiles, error: listError } = await listFiles('proofs', profile.id)
      if (listError) throw listError
      if (proofFiles?.length) {
        const { error: removeError } = await removeFiles(
          'proofs',
          proofFiles.map((file) => `${profile.id}/${file.name}`)
        )
        if (removeError) throw removeError
      }

      const avatarPath = getOwnedAvatarPath(profile)
      if (avatarPath) {
        const { error: removeError } = await removeFiles('avatars', [avatarPath])
        if (removeError) throw removeError
      }

      const { error } = await deleteRejectedApplicant(profile.id)
      if (error) throw error
      setProfiles((prev) => prev.filter((p) => p.id !== profile.id))
    } catch (err) {
      console.error('Could not delete applicant:', err)
      window.alert('Something went wrong')
    } finally {
      setDeletingId(null)
    }
  }

  // ── View proof document (signed URL for private bucket) ──────────────────────
  async function openProof(profile) {
    if (!profile.proof_url) { alert('No proof document on file for this resident.'); return }
    setProofBusy(profile.id)

    let url = profile.proof_url
    if (!url.startsWith('http')) {
      // Private bucket → need a signed URL
      const { data, error } = await createSignedUrl('proofs', profile.proof_url, 120)

      if (error) { console.error('Could not load proof:', error); alert('Something went wrong'); setProofBusy(null); return }
      url = data.signedUrl
    }

    setProofBusy(null)
    setProofModal({
      profileId: profile.id,
      name: profile.full_name,
      url,
      requestedRole: profile.requested_role,
      verificationStatus: profile.verification_status,
      label: profile.requested_role === 'staff' ? 'Staff Credentials' : 'Proof of Residency',
    })
  }

  // ── Derived lists ────────────────────────────────────────────────────────────
  const counts = {
    pending:  profiles.filter((p) => p.verification_status === 'pending').length,
    approved: profiles.filter((p) => p.verification_status === 'approved').length,
    rejected: profiles.filter((p) => p.verification_status === 'rejected').length,
  }
  const visible = profiles.filter((p) => p.verification_status === tab)

  // ── Render ───────────────────────────────────────────────────────────────────
  return (
    <section className="panel">
      {/* Header */}
      <div className="panel-heading">
        <div>
          <h2>Account Verification Queue</h2>
          <p>Review residency and official-staff applications before granting account access.</p>
        </div>
        <button className="button button-outline" onClick={fetchProfiles}>↻ Refresh</button>
      </div>

      {/* Tabs */}
      <div className="admin-tabs">
        {[['pending','Pending'],['approved','Approved'],['rejected','Rejected']].map(([key,label]) => (
          <button
            key={key}
            type="button"
            className={`admin-tab ${tab === key ? 'admin-tab-active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
            <span className={`admin-tab-badge ${key}`}>{counts[key]}</span>
          </button>
        ))}
      </div>

      {/* States */}
      {status === 'loading' && <p className="loading-state">Loading profiles…</p>}
      {status === 'error'   && (
        <div className="alert-error">
          {errorMsg}
          <button className="alert-link" onClick={fetchProfiles}>Try again</button>
        </div>
      )}
      {status === 'ready' && visible.length === 0 && (
        <div className="vu-empty">
          <div className="vu-empty-icon">
            {tab === 'pending' ? '📋' : tab === 'approved' ? '✓' : '✗'}
          </div>
          <p>No <strong>{tab}</strong> applications right now.</p>
        </div>
      )}

      {/* Profile cards */}
      {status === 'ready' && visible.length > 0 && (
        <div className="vu-grid">
          {visible.map((p) => (
            <div className="vu-card" key={p.id}>
              {/* Left: avatar + name */}
              <div className="vu-card-left">
                {p.avatar_url ? (
                  <img src={p.avatar_url} alt={p.full_name} className="vu-avatar" />
                ) : (
                  <div className="vu-avatar vu-avatar-placeholder">
                    {p.full_name?.charAt(0)?.toUpperCase() || '?'}
                  </div>
                )}
                <div className="vu-identity">
                  <strong className="vu-name">{p.full_name}</strong>
                  {p.requested_role === 'staff' && (
                    <span className="vu-application-type">Official / Staff application</span>
                  )}
                  {p.email && <span className="vu-email" style={{ fontSize: '14px', color: '#4f46e5', fontWeight: 600 }}>{p.email}</span>}
                  <span className="vu-address">📍 {p.address || '—'}</span>
                  <span className="vu-joined">Joined {new Date(p.created_at).toLocaleDateString('en-PH', { year:'numeric',month:'short',day:'numeric' })}</span>
                </div>
              </div>

              {/* Right: status badge + actions */}
              <div className="vu-card-right">
                {/* Status badge */}
                <span className={`vu-status-badge vs-${p.verification_status}`}>
                  {p.verification_status}
                </span>

                {/* Role selector */}
                <label className="vu-role-wrap">
                  <span>Role</span>
                  <select
                    className="vu-role-select"
                    value={p.role}
                    onChange={(e) => setRole(p.id, e.target.value)}
                    disabled={saving}
                  >
                    <option value="resident">Resident</option>
                    <option value="staff" disabled={p.verification_status !== 'approved'}>Staff</option>
                    <option value="admin" disabled={p.verification_status !== 'approved'}>Admin</option>
                  </select>
                </label>

                {/* Proof button */}
                {p.proof_url ? (
                  <button
                    className="vu-btn vu-btn-proof"
                    onClick={() => openProof(p)}
                    disabled={proofBusy === p.id}
                  >
                    {proofBusy === p.id
                      ? 'Loading…'
                      : p.requested_role === 'staff' ? 'View Staff Proof' : 'View Proof'}
                  </button>
                ) : (
                  <span style={{ fontSize: '14px', color: 'var(--text-s)', fontStyle: 'italic', padding: '6px 0' }}>
                    No document attached
                  </span>
                )}

                {/* Approve / Reject / Revoke */}
                {tab === 'pending' && (
                  <div className="vu-action-row">
                    <button
                      className="vu-btn vu-btn-approve"
                      onClick={() => setVerification(p.id, 'approved')}
                      disabled={!p.proof_url || saving}
                      title={!p.proof_url ? 'The applicant must upload proof before approval.' : undefined}
                    >
                      {p.requested_role === 'staff' ? 'Approve Staff' : 'Approve Resident'}
                    </button>
                    <button className="vu-btn vu-btn-reject" onClick={() => setVerification(p.id, 'rejected')} disabled={saving}>
                      ✗ Reject
                    </button>
                  </div>
                )}
                {tab === 'approved' && (
                  <button className="vu-btn vu-btn-reject" onClick={() => setVerification(p.id, 'rejected')} disabled={saving}>
                    ✗ Revoke Access
                  </button>
                )}
                {tab === 'rejected' && (
                  <>
                    <button className="vu-btn vu-btn-approve" onClick={() => setVerification(p.id, 'approved')} disabled={saving}>
                      ✓ Re-approve
                    </button>
                    <button type="button" className="button button-outline" disabled={deletingId === p.id} onClick={() => deleteApplicant(p)}>
                      {deletingId === p.id ? 'Deleting…' : '🗑 Delete'}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Proof modal */}
      {proofModal && (
        <div className="vu-modal-backdrop" onClick={() => setProofModal(null)}>
          <div className="vu-modal" onClick={(e) => e.stopPropagation()}>
            <div className="vu-modal-header">
              <strong>{proofModal.label} — {proofModal.name}</strong>
              <button className="vu-modal-close" onClick={() => setProofModal(null)}>✕</button>
            </div>
            <div className="vu-modal-body">
              {proofModal.url.match(/\.(pdf)$/i) ? (
                <iframe src={proofModal.url} title="Proof document" className="vu-modal-iframe" />
              ) : (
                <img src={proofModal.url} alt="Proof document" className="vu-modal-img" />
              )}
            </div>
            <div className="vu-modal-note">
              {proofModal.requestedRole === 'staff'
                ? 'Required: clear Barangay staff ID, appointment/designation letter, or official role proof. Revoke blurry or unrelated photos.'
                : 'Required: clear Barangay Clearance, Certificate of Residency, utility bill, or ID showing Brgy. Ampayon address. Revoke blurry or unrelated photos.'}
            </div>
            <div className="vu-modal-footer">
              <a href={proofModal.url} target="_blank" rel="noopener noreferrer" className="vu-btn vu-btn-proof">
                Open in new tab ↗
              </a>
              {proofModal.verificationStatus !== 'rejected' && (
                <button
                  className="vu-btn vu-btn-reject"
                  onClick={async () => {
                    await setVerification(proofModal.profileId, 'rejected')
                    setProofModal(null)
                  }}
                >
                  ✗ Revoke Invalid Photo
                </button>
              )}
              {proofModal.verificationStatus !== 'approved' && (
                <button
                  className="vu-btn vu-btn-approve"
                  onClick={async () => {
                    await setVerification(proofModal.profileId, 'approved')
                    setProofModal(null)
                  }}
                >
                  ✓ Approve
                </button>
              )}
              <button className="vu-btn vu-btn-outline" onClick={() => setProofModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
