import { useState } from 'react'
import { supabase } from '../lib/supabase'
import './Login.css'

const proofExtensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

// PendingApproval.jsx
// Shown to users who registered but are not yet verified by an admin.
// Props:
//   user               – the Supabase auth user object
//   verificationStatus – 'pending' | 'rejected'
//   onCheckAgain       – async fn from AuthGate to re-fetch the profile

export default function PendingApproval({
  user,
  fullName,
  requestedRole,
  proofUrl,
  verificationStatus,
  onCheckAgain,
}) {
  const isRejected = verificationStatus === 'rejected'
  const isStaffApplication = requestedRole === 'staff'
  const name = fullName || user?.user_metadata?.full_name || user?.email
  const [checking, setChecking] = useState(false)
  const [checked,  setChecked]  = useState(false)   // shows a "you're still pending" message
  const [proofFile, setProofFile] = useState(null)
  const [proofBusy, setProofBusy] = useState(false)
  const [proofError, setProofError] = useState('')
  const [proofSuccess, setProofSuccess] = useState('')

  function handleProofSelect(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!proofExtensions[file.type] || file.size > 10 * 1024 * 1024) {
      setProofError('Choose a JPG, PNG, WebP, or PDF file smaller than 10 MB.')
      event.target.value = ''
      return
    }
    setProofError('')
    setProofSuccess('')
    setProofFile(file)
    event.target.value = ''
  }

  async function handleProofUpload(event) {
    event.preventDefault()
    if (!proofFile) return

    setProofBusy(true)
    setProofError('')
    setProofSuccess('')

    try {
      const extension = proofExtensions[proofFile.type]
      const path = `${user.id}/proof-${Date.now()}.${extension}`
      const { error: uploadError } = await supabase.storage
        .from('proofs')
        .upload(path, proofFile, { upsert: true })
      if (uploadError) throw uploadError

      const { error } = await supabase.rpc('resubmit_proof', { new_proof_path: path })
      if (error) throw error

      setProofFile(null)
      setProofSuccess('Proof uploaded. An administrator will review your application.')
      await onCheckAgain?.()
    } catch (error) {
      console.error('Could not upload verification proof:', error)
      setProofError('Could not upload your proof. Please try again.')
    } finally {
      setProofBusy(false)
    }
  }

  async function handleCheckStatus() {
    setChecking(true)
    setChecked(false)
    try {
      if (onCheckAgain) await onCheckAgain()
    } catch (err) {
      console.error('Check status error:', err)
    } finally {
      setChecking(false)
      setChecked(true)
      setTimeout(() => setChecked(false), 4500)
    }
  }

  return (
    <div className="lp-pending-root">
      <div className="lp-pending-card">

        {/* Icon */}
        <div className={`lp-pending-visual ${isRejected ? 'v-rejected' : ''}`}>
          {isRejected ? '✕' : '⏳'}
        </div>

        {/* Title */}
        <h2>
          {isRejected
            ? (isStaffApplication ? 'Staff application not approved' : 'Application not approved')
            : (isStaffApplication ? 'Staff verification pending' : 'Verification pending')}
        </h2>

        {/* Message */}
        {isRejected ? (
          <p>
            {isStaffApplication
              ? 'Your official credentials were not approved. Please contact the barangay administrator for assistance.'
              : 'Your proof of residency could not be verified for Brgy. Ampayon. Please contact the barangay hall for assistance.'}
          </p>
        ) : (
          <p>
            Hi <strong>{name}</strong>! Your account is waiting for review.
            {isStaffApplication
              ? ' An admin will verify your official credentials. Staff access remains disabled until approval.'
              : ' An admin will review your residency information before activating your account.'}
          </p>
        )}

        {/* Timeline steps */}
        {!isRejected && (
          <div className="lp-pending-timeline">
            <div className="lp-pt-item">
              <div className="lp-pt-num n-done">✓</div>
              <div>
                {proofUrl
                  ? 'Your account information and proof are on file'
                  : 'Your account information is on file; proof upload is still required'}
              </div>
            </div>
            <div className="lp-pt-item">
              <div className="lp-pt-num n-wait">2</div>
              <div>
                {isStaffApplication
                  ? 'Admin reviews your official credentials'
                  : 'Admin reviews your proof of Brgy. Ampayon residency'}
              </div>
            </div>
            <div className="lp-pt-item">
              <div className="lp-pt-num n-later">3</div>
              <div>
                {isStaffApplication
                  ? 'Once approved, you can access staff tools'
                  : 'Once approved, you can report and track issues'}
              </div>
            </div>
          </div>
        )}

        {!isRejected && (
          <div className="lp-pending-upload">
            <h3>
              {proofUrl
                ? (isStaffApplication ? 'Replace official credentials' : 'Replace proof of residency')
                : (isStaffApplication ? 'Upload official credentials' : 'Upload proof of residency')}
            </h3>
            <p>
              {proofUrl
                ? 'A proof document is attached. You can upload a replacement while your application is pending.'
                : isStaffApplication
                  ? 'Your account stays pending until an administrator reviews your staff ID or appointment proof.'
                  : 'Your account stays pending until an administrator reviews your residency proof.'}
            </p>
            <form onSubmit={handleProofUpload}>
              <input
                className="lp-input-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleProofSelect}
                aria-label={isStaffApplication ? 'Choose official credentials' : 'Choose proof of residency'}
              />
              {proofFile && <small>{proofFile.name}</small>}
              {proofError && <div className="lp-alert lp-alert-error" role="alert">{proofError}</div>}
              <button className="lp-pending-check-btn" type="submit" disabled={!proofFile || proofBusy}>
                {proofBusy ? 'Uploading…' : proofUrl ? 'Replace proof for admin review' : 'Upload for admin review'}
              </button>
            </form>
          </div>
        )}
        {proofSuccess && <div className="lp-alert lp-alert-info" role="status">{proofSuccess}</div>}

        {/* "Still pending" feedback after check */}
        {checked && (
          <div className="lp-alert lp-alert-info" style={{ marginBottom: 12, textAlign: 'left' }}>
            <span className="lp-alert-icon">i</span>
            Your account is still pending. Please wait for an admin to review your {isStaffApplication ? 'official credentials' : 'residency information'}.
          </div>
        )}

        {/* Check status button */}
        {!isRejected && (
          <button
            className="lp-pending-check-btn"
            onClick={handleCheckStatus}
            disabled={checking}
          >
            {checking ? 'Checking…' : '↻ Check my status now'}
          </button>
        )}

        {/* Sign out */}
        <button
          className="lp-pending-signout"
          onClick={() => supabase.auth.signOut()}
        >
          Sign out
        </button>

      </div>
    </div>
  )
}
