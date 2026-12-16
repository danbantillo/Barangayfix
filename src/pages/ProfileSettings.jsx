import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

const avatarExtensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export default function ProfileSettings({ user, profile, onProfileUpdated }) {
  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [address, setAddress] = useState(profile?.address || '')
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(null)
  const [removeAvatar, setRemoveAvatar] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const avatarInputRef = useRef(null)

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
  }, [avatarPreview])

  const currentAvatar = avatarPreview || (!removeAvatar ? profile?.avatar_url : null)
  const addressChanged = address.trim() !== (profile?.address || '').trim()
  const requiresReview = addressChanged
    && profile?.role === 'resident'
    && profile?.verification_status === 'approved'

  function handleAvatarChange(event) {
    const file = event.target.files?.[0]
    if (!file) return

    if (!avatarExtensions[file.type] || file.size > 5 * 1024 * 1024) {
      setErrorMessage('Choose a JPG, PNG, or WebP image smaller than 5 MB.')
      event.target.value = ''
      return
    }

    setErrorMessage('')
    setSuccessMessage('')
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
    setRemoveAvatar(false)
    event.target.value = ''
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const normalizedName = fullName.trim()
    const normalizedAddress = address.trim()
    if (!normalizedName || (profile?.role === 'resident' && !normalizedAddress)) {
      setErrorMessage(profile?.role === 'resident'
        ? 'Enter your name and barangay address before saving.'
        : 'Enter your name before saving.')
      return
    }

    setSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      let avatarUrl = profile?.avatar_url || null

      if (avatarFile) {
        const extension = avatarExtensions[avatarFile.type]
        const path = `${user.id}/profile-${Date.now()}.${extension}`
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(path, avatarFile, { upsert: true })
        if (uploadError) throw uploadError

        avatarUrl = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
      } else if (removeAvatar) {
        avatarUrl = null
      }

      const { data, error } = await supabase
        .from('profiles')
        .update({
          full_name: normalizedName,
          address: normalizedAddress,
          avatar_url: avatarUrl,
        })
        .eq('id', user.id)
        .select('id')
        .maybeSingle()

      if (error) throw error
      if (!data) throw new Error('Your profile could not be updated.')

      setFullName(normalizedName)
      setAddress(normalizedAddress)
      setAvatarFile(null)
      setAvatarPreview(null)
      setRemoveAvatar(false)
      setSuccessMessage(requiresReview
        ? 'Address updated. Your account is awaiting verification again.'
        : 'Your profile has been saved.')
      await onProfileUpdated?.()
    } catch (error) {
      console.error('Could not save profile:', error)
      setErrorMessage('Could not save your profile. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="panel profile-settings">
      <div className="panel-heading">
        <div>
          <h2>My Profile</h2>
          <p>Update the information shown on your BarangayFix account.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="profile-settings-layout">
          <div className="profile-photo-section">
            <div className="profile-photo-preview">
              {currentAvatar ? (
                <img src={currentAvatar} alt={`${fullName || 'Profile'} profile photo`} />
              ) : (
                <span>{fullName.trim().charAt(0).toUpperCase() || '?'}</span>
              )}
            </div>
            <div className="profile-photo-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={() => avatarInputRef.current?.click()}
                disabled={saving}
              >
                Change photo
              </button>
              {(currentAvatar || avatarFile) && (
                <button
                  type="button"
                  className="profile-remove-photo"
                  onClick={() => {
                    setAvatarFile(null)
                    setAvatarPreview(null)
                    setRemoveAvatar(Boolean(profile?.avatar_url))
                    setErrorMessage('')
                  }}
                  disabled={saving}
                >
                  Remove
                </button>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
                hidden
              />
            </div>
            <small>JPG, PNG, or WebP. Maximum 5 MB.</small>
          </div>

          <div className="profile-fields">
            <label className="profile-field">
              <span>Full name</span>
              <input
                type="text"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                maxLength={120}
                required
              />
            </label>

            <label className="profile-field">
              <span>Barangay address</span>
              <input
                type="text"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                maxLength={300}
                required={profile?.role === 'resident'}
              />
            </label>

            <label className="profile-field">
              <span>Email address</span>
              <input type="email" value={user?.email || ''} readOnly disabled />
              <small>Email is managed by your sign-in account.</small>
            </label>
          </div>
        </div>

        {requiresReview && (
          <p className="profile-review-notice" role="status">
            Changing your address will send your account back for residency review.
          </p>
        )}
        {errorMessage && <p className="alert-error" role="alert">{errorMessage}</p>}
        {successMessage && <p className="profile-success" role="status">{successMessage}</p>}

        <div className="profile-save-row">
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      </form>
    </section>
  )
}
