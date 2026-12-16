import { useCallback, useEffect, useState } from 'react'
import { createIssueUpdate, deleteMyIssueComment, fetchIssueDetails, fetchIssueUpdates, updateIssueStatus, updateMyIssueComment } from '../services/issues'
import { fetchAdminProfiles, fetchStaffById } from '../services/staff'
import { createIssueNotification } from '../services/notifications'
import { createSignedUrl, removeFiles, uploadIssuePhoto } from '../services/storage'

function IssuePhoto({ path, alt, className, onClick }) {
  const [photo, setPhoto] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    createSignedUrl('issue-photos', path, 3600).then(({ data, error }) => {
      if (error) throw error
      if (!data?.signedUrl) throw new Error('No signed URL was returned for the issue photo.')
      if (active) setPhoto({ path, url: data.signedUrl })
    }).catch((error) => {
      console.error('Could not load private issue photo:', error)
      if (active) setPhoto({ path, error: true })
    })
    return () => { active = false }
  }, [attempt, path])

  const currentPhoto = photo?.path === path ? photo : null

  if (currentPhoto?.error) {
    return (
      <p className="alert-error" role="alert">
        Photo could not be loaded.{' '}
        <button type="button" className="alert-link" onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </button>
      </p>
    )
  }

  if (!currentPhoto) return <p className="loading-state">Loading photo…</p>

  return (
    <img
      src={currentPhoto.url}
      alt={alt}
      className={className}
      onClick={() => onClick?.(currentPhoto.url)}
    />
  )
}

// IssueDetailsModal.jsx
// Displays full issue details, assigned officer info, and a live timeline
// of comments, progress updates, and photos.
// Residents can comment; staff and admins can post progress updates.

export default function IssueDetailsModal({
  issue,
  currentUser,
  currentProfile,
  onClose,
  onIssueUpdated,
}) {
  const [updates, setUpdates] = useState([])
  const [activeIssue, setActiveIssue] = useState(null)
  const [assignedStaff, setAssignedStaff] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingUpdateId, setDeletingUpdateId] = useState(null)
  const [editingUpdateId, setEditingUpdateId] = useState(null)
  const [editUpdateCaption, setEditUpdateCaption] = useState('')
  const [savingUpdateId, setSavingUpdateId] = useState(null)
  const [updateError, setUpdateError] = useState('')

  // Form state for posting a new update
  const [caption, setCaption] = useState('')
  const [newStatus, setNewStatus] = useState('Pending')
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [activePhoto, setActivePhoto] = useState(null)

  const isStaffOrAdmin =
    currentProfile?.role === 'admin' ||
    currentProfile?.role === 'staff'

  const isAssignee =
    activeIssue?.assigned_to && activeIssue?.assigned_to === currentUser?.id

  const canChangeStatus =
    currentProfile?.role === 'admin' ||
    (currentProfile?.role === 'staff' && isAssignee)

  const canPostUpdate =
    Boolean(activeIssue) &&
    (isStaffOrAdmin || isAssignee || activeIssue?.user_id === currentUser?.id)
  const issueId = issue?.id
  const entryLabel = isStaffOrAdmin ? 'progress update' : 'comment'

  const reportPhotoPath = activeIssue?.photo_path

  const loadDetails = useCallback(async () => {
    if (!issueId) return null
    try {
      const [issueResult, updatesResult] = await Promise.all([
        fetchIssueDetails(issueId),
        fetchIssueUpdates(issueId),
      ])
      if (issueResult.error) throw issueResult.error
      if (updatesResult.error) throw updatesResult.error
      if (!issueResult.data) throw new Error('This report could not be found.')

      let staffData = null
      if (issueResult.data.assigned_to) {
        const { data, error } = await fetchStaffById(issueResult.data.assigned_to)
        if (error) throw error
        staffData = data
      }
      return {
        issue: issueResult.data,
        updates: updatesResult.data || [],
        assignedStaff: staffData,
      }
    } catch (error) {
      throw new Error('Could not load issue details.', { cause: error })
    }
  }, [issueId])

  useEffect(() => {
    let active = true
    loadDetails().then((data) => {
      if (!active || !data) return
      setActiveIssue(data.issue)
      setNewStatus(data.issue.status || 'Pending')
      setUpdates(data.updates)
      setAssignedStaff(data.assignedStaff)
      setLoadError('')
      setLoading(false)
    }).catch((error) => {
      if (!active) return
      console.error('Could not load issue details:', error)
      setActiveIssue(null)
      setUpdates([])
      setAssignedStaff(null)
      setLoadError('Could not load this report’s details. You may not have access to it.')
      setLoading(false)
    })
    return () => { active = false }
  }, [loadDetails])

  function handlePhotoSelect(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setActionError('Choose a JPG, PNG, or WebP image smaller than 5 MB.')
      e.target.value = ''
      return
    }
    setActionError('')
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  async function handlePostUpdate(e) {
    e.preventDefault()
    if (!caption.trim() && !photoFile) return
    setSubmitting(true)
    setActionError('')
    let uploadedPhotoPath = null
    let updateSaved = false

    try {
      const currentIssue = activeIssue
      if (!currentIssue) {
        throw new Error('Issue details are not loaded.')
      }
      const updateCaption = caption.trim() || (photoFile ? 'Photo attached.' : '')
      const statusChanged = canChangeStatus && newStatus !== currentIssue.status
      if (photoFile) {
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[photoFile.type]
        const path = `${currentUser.id}/updates/${currentIssue.id}_${crypto.randomUUID()}.${ext}`
        const { error: uploadErr } = await uploadIssuePhoto(path, photoFile, photoFile.type)
        if (uploadErr) throw uploadErr
        uploadedPhotoPath = path
      }

      const authorName =
        currentProfile?.full_name ||
        currentUser?.user_metadata?.full_name
      const authorRole = currentProfile?.role || 'resident'
      const commentTitle = `${authorName} commented on ${currentIssue.title}`.slice(0, 120)
      let adminProfiles = []

      if (authorRole !== 'admin') {
        const { data, error } = await fetchAdminProfiles()
        if (error) throw error
        adminProfiles = data || []
      }

      let newUpdate
      let savedUpdates
      if (statusChanged) {
        await updateIssueStatus(currentIssue.id, newStatus, updateCaption, uploadedPhotoPath)
        updateSaved = true
        setActiveIssue((current) => ({ ...current, status: newStatus }))

        const { data, error: updatesErr } = await fetchIssueUpdates(currentIssue.id)
        if (updatesErr) throw updatesErr
        savedUpdates = data
        newUpdate = savedUpdates?.[savedUpdates.length - 1]
        if (!newUpdate) throw new Error('The saved update could not be loaded.')
      } else {
        const { data, error: updateErr } = await createIssueUpdate({
          issue_id: currentIssue.id,
          user_id: currentUser?.id,
          author_name: authorName,
          author_role: authorRole,
          caption: updateCaption,
          photo_url: uploadedPhotoPath,
          status_change: null,
        })

        if (updateErr) throw updateErr
        newUpdate = data
        updateSaved = true
      }

      const notifs = []

      if (currentIssue.user_id && currentIssue.user_id !== currentUser?.id) {
        notifs.push({
          user_id: currentIssue.user_id,
          title: statusChanged
            ? `Status changed to ${newStatus}`
            : commentTitle,
          message: `${authorName} (${authorRole === 'staff' ? 'Barangay Officer' : authorRole}): "${updateCaption.slice(0, 80)}"`,
          issue_id: currentIssue.id,
        })
      }

      if (currentIssue.assigned_to && currentIssue.assigned_to !== currentUser?.id) {
        notifs.push({
          user_id: currentIssue.assigned_to,
          title: statusChanged
            ? `Update on "${currentIssue.title}"`
            : commentTitle,
          message: `${authorName}: "${updateCaption.slice(0, 80)}"`,
          issue_id: currentIssue.id,
        })
      }

      if (authorRole !== 'admin') {
        if (adminProfiles && adminProfiles.length > 0) {
          for (const adm of adminProfiles) {
            if (adm.id !== currentUser?.id) {
              notifs.push({
                user_id: adm.id,
                title: statusChanged
                  ? `Report Update: "${currentIssue.title}"`
                  : commentTitle,
                message: `${authorName} (${authorRole}): "${updateCaption.slice(0, 80)}"`,
                issue_id: currentIssue.id,
              })
            }
          }
        }
      }

      const notifiedRecipients = new Set()
      const uniqueNotifs = notifs.filter((notification) => {
        if (notifiedRecipients.has(notification.user_id)) return false
        notifiedRecipients.add(notification.user_id)
        return true
      })

      if (uniqueNotifs.length > 0) {
        const results = await Promise.all(uniqueNotifs.map((notification) =>
          createIssueNotification(notification)
        ))
        const notificationError = results.find((result) => result.error)?.error
        if (notificationError) {
          console.error('Update saved, but notifications could not be sent:', notificationError)
          setActionError(`Your ${entryLabel} was saved, but one or more notifications could not be sent.`)
        }
      }

      if (statusChanged) setUpdates(savedUpdates)
      else setUpdates((prev) => [...prev, newUpdate])
      setCaption('')
      setPhotoFile(null)
      setPhotoPreview(null)
      setNewStatus(newStatus)
      if (onIssueUpdated) onIssueUpdated()
    } catch (err) {
      console.error('Could not post issue update:', err)
      if (uploadedPhotoPath && !updateSaved) {
        try {
          const { error: cleanupError } = await removeFiles('issue-photos', [uploadedPhotoPath])
          if (cleanupError) console.error('Could not remove uploaded issue photo:', cleanupError)
        } catch (cleanupError) {
          console.error('Could not remove uploaded issue photo:', cleanupError)
        }
      }
      setActionError('Something went wrong')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDeleteUpdate(update) {
    if (!window.confirm('Delete this comment? This cannot be undone.')) return

    setDeletingUpdateId(update.id)
    setDeleteError('')
    try {
      const { data, error } = await deleteMyIssueComment(update.id, currentUser.id)
      if (error) throw error
      if (!data) {
        setDeleteError('This comment was not deleted. It may already have been removed.')
        return
      }
      setUpdates((current) => current.filter((item) => item.id !== update.id))
      if (editingUpdateId === update.id) setEditingUpdateId(null)
    } catch (error) {
      console.error('Could not delete issue comment:', error)
      setDeleteError('Could not delete this comment. Please try again.')
    } finally {
      setDeletingUpdateId(null)
    }
  }

  async function handleSaveUpdate(event, update) {
    event.preventDefault()
    const captionValue = editUpdateCaption.trim()
    if (!captionValue) {
      setUpdateError('A comment cannot be empty.')
      return
    }

    setSavingUpdateId(update.id)
    setUpdateError('')
    try {
      const { data, error } = await updateMyIssueComment(update.id, currentUser.id, captionValue)
      if (error) throw error
      if (!data) throw new Error('The comment was not updated.')

      setUpdates((current) => current.map((item) =>
        item.id === update.id ? { ...item, caption: captionValue } : item
      ))
      setEditingUpdateId(null)
    } catch (error) {
      console.error('Could not update issue comment:', error)
      setUpdateError('Could not update this comment. Please try again.')
    } finally {
      setSavingUpdateId(null)
    }
  }

  return (
    <div className="idm-backdrop" onClick={onClose}>
      <div className="idm-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="idm-header">
          <div className="idm-header-info">
            {activeIssue ? (
              <>
                <div className="idm-tag-row">
                  <span className="category-tag">{activeIssue.category}</span>
                  <span className={`status ${activeIssue.status.toLowerCase().replace(/\s+/g, '-')}`}>
                    {activeIssue.status}
                  </span>
                  <span className="idm-id-pill">Report #{activeIssue.id}</span>
                </div>
                <h2 className="idm-title">{activeIssue.title}</h2>
                <p className="idm-location">📍 {activeIssue.location}</p>
              </>
            ) : (
              <h2 className="idm-title">{loading ? 'Loading report…' : 'Report unavailable'}</h2>
            )}
          </div>
          <button className="idm-close-btn" onClick={onClose} aria-label="Close">

          </button>
        </div>

        {/* Content Body */}
        <div className="idm-body">
          {loading && <p className="loading-state">Loading report details…</p>}
          {!loading && loadError && <p className="alert-error" role="alert">{loadError}</p>}

          {/* Main info panel (only rendered from RLS-verified DB response) */}
          {!loading && !loadError && activeIssue && (
            <>
              <div className="idm-desc-box">
                <h4>Description</h4>
                <p>{activeIssue.description}</p>
                {reportPhotoPath && (
                  <div className="idm-t-photo-wrap">
                    <IssuePhoto
                      path={reportPhotoPath}
                      alt="Photo attached to this report"
                      className="idm-t-photo"
                      onClick={setActivePhoto}
                    />
                    <span className="idm-photo-hint">🔍 Click to zoom</span>
                  </div>
                )}
                <div className="idm-meta-footer">
                  <span>📅 Reported on {new Date(activeIssue.created_at).toLocaleDateString('en-PH', { dateStyle: 'medium' })}</span>
                  {assignedStaff ? (
                    <span className="idm-officer-pill">
                      Assigned officer: <strong>{assignedStaff.full_name}</strong> ({assignedStaff.role})
                    </span>
                  ) : (
                    <span className="idm-unassigned-pill">⏳ Awaiting Officer Assignment</span>
                  )}
                </div>
              </div>

              {/* Progress & Live Timeline */}
              <div className="idm-timeline-section">
                <h3 className="idm-timeline-title">
                  <span>📋 Comments &amp; Official Progress</span>
                  <span className="idm-count-badge">{updates.length}</span>
                </h3>
                {deleteError && <p className="alert-error" role="alert">{deleteError}</p>}

            {!loading && updates.length === 0 && (
              <div className="idm-no-updates">
                <span className="idm-nu-icon">💬</span>
                <p>{isStaffOrAdmin ? 'No progress updates posted yet.' : 'No comments yet.'}</p>
                <small>
                  {isStaffOrAdmin
                    ? 'Post an official status note or progress update below.'
                    : 'Start the conversation with the barangay team below.'}
                </small>
              </div>
            )}

            {!loading && updates.length > 0 && (
              <div className="idm-timeline-list">
                {updates.map((up) => {
                  const isOfficer = up.author_role === 'staff' || up.author_role === 'officer'
                  const isAdminRole = up.author_role === 'admin'

                  return (
                    <div
                      key={up.id}
                      className={`idm-t-card ${isOfficer ? 'idm-t-officer' : ''} ${isAdminRole ? 'idm-t-admin' : ''}`}
                    >
                      <div className="idm-t-top">
                        <div className="idm-t-author">
                          <span className="idm-t-avatar">
                            {up.author_name?.trim().charAt(0).toUpperCase() || '?'}
                          </span>
                          <div>
                            <strong>{up.author_name}</strong>
                            <span className={`idm-t-role-pill role-${up.author_role}`}>
                              {up.author_role === 'staff' ? 'Barangay Officer' : up.author_role}
                            </span>
                          </div>
                        </div>
                        <span className="idm-t-time">
                          {new Date(up.created_at).toLocaleString([], {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                        {up.status_change === null && up.user_id === currentUser?.id && (
                          <div className="idm-comment-actions">
                            <button
                              type="button"
                              className="button button-outline"
                              style={{ padding: '4px 8px', fontSize: 12 }}
                              disabled={savingUpdateId === up.id || deletingUpdateId === up.id}
                              onClick={() => {
                                setEditingUpdateId(up.id)
                                setEditUpdateCaption(up.caption)
                                setUpdateError('')
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="button button-outline"
                              style={{ padding: '4px 8px', fontSize: 12 }}
                              disabled={deletingUpdateId === up.id || savingUpdateId === up.id}
                              onClick={() => handleDeleteUpdate(up)}
                            >
                              {deletingUpdateId === up.id ? 'Deleting…' : 'Delete'}
                            </button>
                          </div>
                        )}
                      </div>

                      {up.status_change && (
                        <div className="idm-t-status-change">
                          🔄 Changed status to <strong>{up.status_change}</strong>
                        </div>
                      )}

                      {editingUpdateId === up.id ? (
                        <form onSubmit={(event) => handleSaveUpdate(event, up)}>
                          <textarea
                            className="idm-caption-input"
                            value={editUpdateCaption}
                            onChange={(event) => setEditUpdateCaption(event.target.value)}
                            maxLength={2000}
                            required
                            disabled={savingUpdateId === up.id}
                          />
                          {updateError && <p className="alert-error" role="alert">{updateError}</p>}
                          <div className="idm-comment-actions">
                            <button
                              type="button"
                              className="button button-outline"
                              disabled={savingUpdateId === up.id}
                              onClick={() => setEditingUpdateId(null)}
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="button button-primary"
                              disabled={savingUpdateId === up.id}
                            >
                              {savingUpdateId === up.id ? 'Saving…' : 'Save comment'}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <p className="idm-t-caption">{up.caption}</p>
                      )}

                      {up.photo_url && (
                        <div className="idm-t-photo-wrap">
                          <IssuePhoto
                            path={up.photo_url}
                            alt="Progress inspection"
                            className="idm-t-photo"
                            onClick={setActivePhoto}
                          />
                          <span className="idm-photo-hint">🔍 Click to zoom</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Form to post updates */}
          {canPostUpdate && (
            <form onSubmit={handlePostUpdate} className="idm-update-form">
              <h4>{isStaffOrAdmin ? '💬 Post Action or Progress Update' : '💬 Add a comment'}</h4>
              {actionError && <p className="alert-error" role="alert">{actionError}</p>}

              <div className="idm-form-row">
                <textarea
                  className="idm-caption-input"
                  placeholder={isStaffOrAdmin
                    ? 'Describe the inspection, repair progress, or action taken...'
                    : 'Write a comment about this report...'}
                  rows={3}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  required={!photoFile}
                />
              </div>

              {/* Status selector (for admin/staff/assignee) */}
              {canChangeStatus && (
                <div className="idm-status-row">
                  <label>Update issue status:</label>
                  <select
                    className="idm-select"
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress (Ongoing Action)</option>
                    <option value="Resolved">Resolved (Completed)</option>
                  </select>
                </div>
              )}

              {/* Photo file picker */}
              <div className="idm-photo-picker-row">
                <label className="idm-file-label">
                  {isStaffOrAdmin ? '📷 Attach photo of repair / progress' : '📷 Attach a photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoSelect}
                    style={{ display: 'none' }}
                  />
                </label>
                {photoFile && (
                  <span className="idm-file-name">
                    ✓ {photoFile.name}
                    <button
                      type="button"
                      className="idm-remove-file"
                      onClick={() => { setPhotoFile(null); setPhotoPreview(null) }}
                    >
                      ✕
                    </button>
                  </span>
                )}
              </div>

              {photoPreview && (
                <div className="idm-preview-box">
                  <img src={photoPreview} alt="Preview" />
                </div>
              )}

              <button
                type="submit"
                className="button button-primary idm-submit-btn"
                disabled={submitting || (!caption.trim() && !photoFile)}
              >
                {submitting
                  ? (isStaffOrAdmin ? 'Posting Update…' : 'Posting Comment…')
                  : (isStaffOrAdmin ? 'Post Official Update' : 'Post Comment')}
              </button>
            </form>
          )}
            </>
          )}
        </div>

        {/* Photo zoom modal */}
        {activePhoto && (
          <div className="idm-zoom-backdrop" onClick={() => setActivePhoto(null)}>
            <div className="idm-zoom-content">
              <img src={activePhoto} alt="Enlarged inspection" />
              <button className="idm-zoom-close" onClick={() => setActivePhoto(null)}>✕</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
