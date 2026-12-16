import { useState } from 'react'
import { supabase } from '../lib/supabase'

// ReportIssue.jsx
// Lets a logged-in user submit a new barangay issue (with an optional photo).
// Props:
//   user    – the Supabase auth user object (passed from App)
//   goTo    – function to navigate to another page (e.g. goTo('myReports'))

const ALLOWED_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const MAX_PHOTO_BYTES = 5 * 1024 * 1024

const EMPTY_FORM = { title: '', description: '', location: '', category: 'Road' }

export default function ReportIssue({ user, goTo }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [photo, setPhoto] = useState(null)
  const [photoError, setPhotoError] = useState('')
  const [photoKey, setPhotoKey] = useState(0) // changing this resets the file input

  // 'idle' | 'loading' | 'success' | 'error'
  const [status, setStatus] = useState('idle')
  const [errorMsg, setErrorMsg] = useState('')

  function handleChange(event) {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  function resetPhoto() {
    setPhoto(null)
    setPhotoError('')
    setPhotoKey((k) => k + 1)
  }

  // Client-side check is for friendly UX only; the bucket enforces the real rules
  function handlePhotoChange(event) {
    const file = event.target.files?.[0]
    setPhotoError('')
    if (!file) {
      setPhoto(null)
      return
    }
    if (!ALLOWED_TYPES[file.type]) {
      setPhotoError('Please choose a JPG, PNG, or WebP image.')
      setPhoto(null)
      event.target.value = ''
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('The photo must be 5 MB or smaller.')
      setPhoto(null)
      event.target.value = ''
      return
    }
    setPhoto(file)
  }

  function clearForm() {
    setForm(EMPTY_FORM)
    resetPhoto()
    setStatus('idle')
    setErrorMsg('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setStatus('loading')
    setErrorMsg('')

    let photoPath = null
    try {
      if (photo) {
        // We build the file name ourselves; the original name is never trusted
        photoPath = `${user.id}/${crypto.randomUUID()}.${ALLOWED_TYPES[photo.type]}`
        const { error: uploadError } = await supabase.storage
          .from('issue-photos')
          .upload(photoPath, photo, { contentType: photo.type })
        if (uploadError) throw uploadError
      }

      const { error } = await supabase.from('issues').insert({
        title: form.title.trim(),
        description: form.description.trim(),
        location: form.location.trim(),
        category: form.category,
        user_id: user.id,
        status: 'Pending',
        photo_path: photoPath,
      })
      if (error) {
        // Don't leave an orphaned photo if the row could not be saved
        if (photoPath) await supabase.storage.from('issue-photos').remove([photoPath])
        throw error
      }

      setStatus('success')
      setForm(EMPTY_FORM)
      resetPhoto()
    } catch (error) {
      console.error('Could not submit report:', error)
      setStatus('error')
      setErrorMsg('Could not submit your report. Please try again.')
    }
  }

  return (
    <section className="panel form-panel">
      <div className="panel-heading">
        <div>
          <h2>Submit a Community Issue</h2>
          <p>Provide details so the issue can be identified and reviewed.</p>
        </div>
      </div>

      {status === 'success' && (
        <div className="alert-success">
          ✓ Report submitted successfully!{' '}
          <button
            type="button"
            className="alert-link"
            onClick={() => goTo('myReports')}
          >
            View My Reports →
          </button>
        </div>
      )}

      {status === 'error' && (
        <div className="alert-error">✗ {errorMsg}</div>
      )}

      <form onSubmit={handleSubmit} className="report-form">
        <label>
          Issue Title
          <input
            name="title"
            value={form.title}
            onChange={handleChange}
            placeholder="e.g. Damaged road near the school"
            minLength={3}
            maxLength={150}
            required
            disabled={status === 'loading'}
          />
        </label>

        <label>
          Issue Category
          <select
            name="category"
            value={form.category}
            onChange={handleChange}
            disabled={status === 'loading'}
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
            value={form.location}
            onChange={handleChange}
            placeholder="Street, purok, or nearby landmark"
            required
            disabled={status === 'loading'}
          />
        </label>

        <label>
          Description
          <textarea
            name="description"
            value={form.description}
            onChange={handleChange}
            placeholder="Describe the issue and why it needs attention."
            rows={5}
            minLength={5}
            maxLength={2000}
            required
            disabled={status === 'loading'}
          />
        </label>

        <label>
          Photo (optional, JPG/PNG/WebP, max 5 MB)
          <input
            key={photoKey}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoChange}
            disabled={status === 'loading'}
          />
          {photoError && <span className="alert-error" role="alert">{photoError}</span>}
        </label>

        <div className="form-actions">
          <button
            type="button"
            className="button button-outline"
            onClick={clearForm}
            disabled={status === 'loading'}
          >
            Clear Form
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={status === 'loading'}
          >
            {status === 'loading' ? 'Submitting…' : 'Submit Report'}
          </button>
        </div>
      </form>
    </section>
  )
}