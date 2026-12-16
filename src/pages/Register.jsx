import { Fragment, useEffect, useState } from 'react'
import BrandMark from '../components/BrandMark'
import { verifyProofFile } from '../lib/imageVerification'
import { supabase } from '../lib/supabase'
import './Login.css'

// Register.jsx — resident registration and staff applications for Brgy. Ampayon

const passwordRules = [
  { label: '12 characters or more', test: (value) => value.length >= 12 },
  { label: 'Uppercase letter', test: (value) => /\p{Lu}/u.test(value) },
  { label: 'Lowercase letter', test: (value) => /\p{Ll}/u.test(value) },
  { label: 'Number', test: (value) => /\p{N}/u.test(value) },
  { label: 'Symbol (such as ! or #)', test: (value) => /[\p{P}\p{S}]/u.test(value) },
]
const existingEmailMessage = 'This email is already registered and cannot be used to create a duplicate account. Sign in or use a different email address.'

function isExistingEmailError(error) {
  const code = error.code?.toLowerCase()
  const message = error.message?.toLowerCase() ?? ''
  return code === 'user_already_exists'
    || code === 'email_exists'
    || /already (?:been )?(?:registered|exists)/.test(message)
}

function friendlyError(err, fallback) {
  console.error(fallback, err)
  return fallback
}

function knownError(message) {
  const error = new Error(message)
  error.userMessage = message
  return error
}

export default function Register({
  requestedRole = 'resident',
  goBack,
  onRegistrationStart,
  onRegistrationComplete,
}) {
  const [step, setStep] = useState(1)
  const [registeredUserId, setRegisteredUserId] = useState(null)
  const [registeredEmail, setRegisteredEmail] = useState('')
  const [applicationRole, setApplicationRole] = useState(requestedRole === 'staff' ? 'staff' : 'resident')
  const [emailVerified, setEmailVerified] = useState(false)
  const [otpType, setOtpType] = useState('signup') // 'signup' | 'email'
  const [otpCode, setOtpCode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  /* Step 1 */
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const completedPasswordRules = passwordRules.filter(({ test }) => test(password)).length
  const passwordCharacterTypes = passwordRules.slice(1).filter(({ test }) => test(password)).length
  const passwordStrength = !password
    ? { level: 0, label: 'Not rated', message: 'Use 12+ characters with uppercase, lowercase, a number, and a symbol.' }
    : completedPasswordRules === passwordRules.length
      ? { level: 4, label: 'Strong', message: 'Strong password. Keep it private and unique to this account.' }
      : password.length >= 12 && passwordCharacterTypes >= 3
        ? { level: 3, label: 'Good', message: 'Good password. Add the remaining character type(s) for the strongest recommendation.' }
        : password.length >= 8 && passwordCharacterTypes >= 2
          ? { level: 2, label: 'Fair', message: 'Fair password. Make it longer and use more character types.' }
          : { level: 1, label: 'Weak', message: 'Weak password. Use 12+ characters and mix uppercase, lowercase, numbers, and symbols.' }
  const isPasswordStrong = passwordStrength.level === 4

  /* Step 3 (Profile photo) */
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(null)

  /* Step 4 (Proof of residency / credentials) */
  const [proofFile, setProofFile] = useState(null)
  const [proofPreview, setProofPreview] = useState(null)
  const [proofChecking, setProofChecking] = useState(false)
  const [proofNotice, setProofNotice] = useState('')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  useEffect(() => {
    if (resendCooldown <= 0) return undefined
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
  }, [avatarPreview])

  useEffect(() => () => {
    if (proofPreview) URL.revokeObjectURL(proofPreview)
  }, [proofPreview])

  /* ── Helpers ── */
  function pickAvatarFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp']
    const maxBytes = 5 * 1024 * 1024
    if (!acceptedTypes.includes(file.type) || file.size > maxBytes) {
      setError('Choose a JPG, PNG, or WebP image smaller than 5 MB.')
      event.target.value = ''
      return
    }
    setError('')
    setInfo('')
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  async function pickProofFile(event) {
    const file = event.target.files?.[0]
    if (!file) return

    setError('')
    setInfo('')
    setProofNotice('')
    setProofChecking(true)

    try {
      const result = await verifyProofFile(file)
      if (!result.valid) {
        setProofFile(null)
        setProofPreview(null)
        event.target.value = ''
        setError(result.reason)
        return
      }

      setProofFile(file)
      setProofPreview(file.type.startsWith('image/') ? URL.createObjectURL(file) : null)
      setProofNotice(
        file.type === 'application/pdf'
          ? 'PDF document accepted. An administrator will verify its contents.'
          : 'Photo clarity check passed. An administrator will verify it matches an accepted document.',
      )
    } catch (err) {
      setProofFile(null)
      setProofPreview(null)
      event.target.value = ''
      setError(err?.userMessage ?? friendlyError(err, 'Could not check the selected file. Please choose another one.'))
    } finally {
      setProofChecking(false)
    }
  }

  async function uploadFile(bucket, userId, file, suffix) {
    const ext = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'application/pdf': 'pdf',
    }[file.type]
    const path = `${userId}/${suffix}.${ext}`
    const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, { upsert: true })
    if (uploadError) throw new Error(`Upload failed (${bucket}): ${uploadError.message}`)
    if (bucket === 'avatars') {
      const { data } = supabase.storage.from(bucket).getPublicUrl(path)
      return data.publicUrl
    }
    return path
  }

  /* ── Step submit handlers ── */
  async function step1Submit(e) {
    e.preventDefault()
    if (busy) return
    setError('')
    setInfo('')

    const normalizedName = fullName.trim()
    const normalizedEmail = email.trim().toLowerCase()

    if (!normalizedName) {
      setError('Please enter your full name.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    if (!isPasswordStrong) {
      setError('Password must be Strong (green) before registering. Meet all 5 requirements below.')
      return
    }

    if (registeredUserId && emailVerified) {
      setStep(3)
      return
    }
    if (registeredUserId && !emailVerified && registeredEmail === normalizedEmail) {
      setStep(2)
      return
    }

    setBusy(true)
    onRegistrationStart?.()
    let accountCreated = false

    try {
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            full_name: normalizedName,
            requested_role: applicationRole,
          },
        },
      })
      if (signUpErr) {
        if (isExistingEmailError(signUpErr)) throw knownError(existingEmailMessage)
        throw new Error(signUpErr.message)
      }
      if (signUpData.user?.identities?.length === 0) {
        throw knownError(existingEmailMessage)
      }

      const userId = signUpData.user?.id
      if (!userId) throw new Error('Could not get user ID after sign-up.')

      accountCreated = true
      setRegisteredUserId(userId)
      setRegisteredEmail(normalizedEmail)
      setEmail(normalizedEmail)

      if (signUpData.session) {
        // Confirm-email is disabled in project settings; force an explicit email OTP check.
        await supabase.auth.signOut()
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: normalizedEmail,
          options: { shouldCreateUser: false },
        })
        if (otpErr) throw new Error(otpErr.message)
        setOtpType('email')
      } else {
        setOtpType('signup')
      }

      setOtpCode('')
      setResendCooldown(60)
      setInfo(`We sent a 6-digit verification code to ${normalizedEmail}.`)
      setStep(2)
    } catch (err) {
      setError(err?.userMessage ?? friendlyError(err, 'Could not start registration. Please try again.'))
      if (!accountCreated) onRegistrationComplete?.()
    } finally {
      setBusy(false)
    }
  }

  async function step2VerifyCode(e) {
    e.preventDefault()
    if (busy) return
    setError('')
    setInfo('')

    const cleanCode = otpCode.replace(/\s+/g, '')
    if (!/^\d{6,8}$/.test(cleanCode)) {
      setError('Enter the 6-digit verification code sent to your email.')
      return
    }

    setBusy(true)
    try {
      const { data, error: verifyErr } = await supabase.auth.verifyOtp({
        email: registeredEmail,
        token: cleanCode,
        type: otpType,
      })
      if (verifyErr) throw new Error(verifyErr.message)

      const verifiedSession = data.session || (await supabase.auth.getSession()).data.session
      if (!verifiedSession || verifiedSession.user.id !== registeredUserId) {
        throw knownError('Email verification succeeded, but we could not start your session. Please sign in and complete setup.')
      }

      setEmailVerified(true)
      setOtpCode('')
      setStep(3)
    } catch (err) {
      setError(err?.userMessage ?? friendlyError(err, 'That code is invalid or expired. Request a new code and try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleResendCode() {
    if (busy || resendCooldown > 0 || !registeredEmail) return
    setError('')
    setInfo('')
    setBusy(true)

    try {
      if (otpType === 'signup') {
        const { error: resendErr } = await supabase.auth.resend({
          type: 'signup',
          email: registeredEmail,
        })
        if (resendErr) throw new Error(resendErr.message)
      } else {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: registeredEmail,
          options: { shouldCreateUser: false },
        })
        if (otpErr) throw new Error(otpErr.message)
      }

      setResendCooldown(60)
      setInfo(`A new verification code was sent to ${registeredEmail}.`)
    } catch (err) {
      setError(err?.userMessage ?? friendlyError(err, 'Could not resend the code. Please wait a moment and try again.'))
    } finally {
      setBusy(false)
    }
  }

  function step3Next(e) {
    e.preventDefault()
    setError('')
    setInfo('')
    setStep(4)
  }

  function skipPhoto() {
    setError('')
    setInfo('')
    setAvatarFile(null)
    setAvatarPreview(null)
    setStep(4)
  }

  async function step4Submit(e) {
    e.preventDefault()
    if (busy || proofChecking) return
    if (!isPasswordStrong || !emailVerified || !registeredUserId) {
      setError('Complete account creation and email verification before submitting.')
      return
    }
    if (!proofFile) {
      setError(applicationRole === 'staff'
        ? 'Please upload clear official credentials for administrator review.'
        : 'Please upload a clear proof-of-residence document.')
      return
    }

    setError('')
    setInfo('')
    setBusy(true)

    try {
      const validation = await verifyProofFile(proofFile)
      if (!validation.valid) {
        setProofFile(null)
        setProofPreview(null)
        setProofNotice('')
        throw knownError(validation.reason)
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError

      let activeSession = sessionData.session
      if (activeSession?.user.id !== registeredUserId) {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: registeredEmail,
          password,
        })
        if (signInError) throw new Error(signInError.message)
        activeSession = signInData.session
      }

      if (activeSession?.user.id !== registeredUserId) {
        throw knownError('Could not authenticate the account being registered. Please sign in again and retry.')
      }

      let avatarUrl = null
      if (avatarFile) {
        avatarUrl = await uploadFile('avatars', registeredUserId, avatarFile, 'avatar')
      }

      const proofUrl = await uploadFile('proofs', registeredUserId, proofFile, 'proof')

      const { data: savedProfile, error: profileErr } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          address: applicationRole === 'resident'
            ? 'Brgy. Ampayon, Butuan City, Agusan del Norte'
            : '',
          avatar_url: avatarUrl,
          proof_url: proofUrl,
        })
        .eq('id', registeredUserId)
        .select('id')
        .maybeSingle()
      if (profileErr) throw new Error(profileErr.message)
      if (!savedProfile) throw knownError('Your profile was not created. Please contact an administrator.')

      setStep(5)
    } catch (err) {
      setError(err?.userMessage ?? friendlyError(err, 'Could not submit your registration. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  /* ── Render ── */
  return (
    <div className="lp-root">
      <LeftPanelRegister requestedRole={applicationRole} />

      <div className="lp-right">
        <div className="lp-form-box">
          {/* Step indicator */}
          {step < 5 && <StepIndicator current={step} />}

          {/* Alerts */}
          {error && (
            <div className="lp-alert lp-alert-error" role="alert" style={{ marginBottom: 20 }}>
              <span className="lp-alert-icon">!</span>
              <span>{error}</span>
            </div>
          )}
          {info && (
            <div className="lp-alert lp-alert-info" role="status" style={{ marginBottom: 20 }}>
              <span className="lp-alert-icon">i</span>
              <span>{info}</span>
            </div>
          )}

          {/* Step 1 — Account basics */}
          {step === 1 && (
            <>
              <div className="lp-form-header">
                <p className="lp-form-eyebrow">Step 1 of 4</p>
                <h2>{applicationRole === 'staff' ? 'Apply for a staff account' : 'Create your resident account'}</h2>
                <p>Start with your basic information and a strong password</p>
              </div>
              <form onSubmit={step1Submit} className="lp-form">
                <div className="lp-field">
                  <label>Account type</label>
                  <div className="lp-role-tabs">
                    <button
                      type="button"
                      className={`lp-role-tab ${applicationRole === 'resident' ? 'active' : ''}`}
                      onClick={() => setApplicationRole('resident')}
                      disabled={busy || Boolean(registeredUserId)}
                    >
                      Resident
                    </button>
                    <button
                      type="button"
                      className={`lp-role-tab ${applicationRole === 'staff' ? 'active' : ''}`}
                      onClick={() => setApplicationRole('staff')}
                      disabled={busy || Boolean(registeredUserId)}
                    >
                      Official / Staff
                    </button>
                  </div>
                  <span className="lp-field-hint">
                    {applicationRole === 'staff'
                      ? 'This submits a staff application. An admin must approve your official proof before staff access is granted.'
                      : 'Resident access requires admin approval of your proof of residency.'}
                  </span>
                </div>
                <div className="lp-field">
                  <label htmlFor="register-full-name">Full name</label>
                  <input
                    id="register-full-name"
                    className="lp-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Juan dela Cruz"
                    required
                  />
                </div>
                <div className="lp-field">
                  <label htmlFor="register-email">Email address</label>
                  <input
                    id="register-email"
                    className="lp-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="yourname@email.com"
                    disabled={busy || Boolean(registeredUserId)}
                    required
                  />
                </div>
                <div className="lp-field">
                  <label htmlFor="register-password">Password</label>
                  <input
                    id="register-password"
                    className="lp-input"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    minLength={12}
                    autoComplete="new-password"
                    aria-describedby="password-guidance password-strength-message"
                    disabled={busy || Boolean(registeredUserId)}
                    required
                  />
                  <div className={`lp-password-strength lp-password-strength-${passwordStrength.level}`}>
                    <div className="lp-password-meter" aria-hidden="true">
                      {[1, 2, 3, 4].map((level) => (
                        <span className={passwordStrength.level >= level ? 'filled' : ''} key={level} />
                      ))}
                    </div>
                    <p className="lp-password-strength-message" id="password-strength-message" role="status">
                      <strong>{passwordStrength.label}:</strong> {passwordStrength.message}
                      {!isPasswordStrong && ' Registration requires a Strong (green) password.'}
                    </p>
                    <ul className="lp-password-checks" id="password-guidance">
                      {passwordRules.map(({ label, test }) => {
                        const met = test(password)
                        return (
                          <li className={met ? 'met' : ''} key={label}>
                            <span aria-hidden="true">{met ? '✓' : '○'}</span>
                            {label}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                </div>
                <div className="lp-field">
                  <label htmlFor="register-password-confirm">Confirm password</label>
                  <input
                    id="register-password-confirm"
                    className="lp-input"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="Re-enter your password"
                    minLength={12}
                    autoComplete="new-password"
                    disabled={busy || Boolean(registeredUserId)}
                    required
                  />
                </div>
                <div className="lp-btn-row">
                  <button type="button" className="lp-btn-outline" onClick={goBack} disabled={busy}>Back</button>
                  <button type="submit" className="lp-btn-primary" disabled={busy || !isPasswordStrong}>
                    {busy ? 'Sending code…' : 'Continue'}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* Step 2 — Email verification code */}
          {step === 2 && (
            <>
              <div className="lp-form-header">
                <p className="lp-form-eyebrow">Step 2 of 4</p>
                <h2>Verify your email</h2>
                <p>
                  Enter the verification code sent to <strong>{registeredEmail}</strong> to confirm your email and prevent duplicate accounts.
                </p>
              </div>
              <form onSubmit={step2VerifyCode} className="lp-form">
                <div className="lp-field">
                  <label htmlFor="register-email-code">Email verification code</label>
                  <input
                    id="register-email-code"
                    className="lp-input lp-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="Enter 6-digit code"
                    minLength={6}
                    maxLength={8}
                    required
                  />
                  <div className="lp-otp-actions">
                    <span className="lp-field-hint" style={{ marginLeft: 0 }}>
                      Check your inbox or spam folder for the code.
                    </span>
                    <button
                      type="button"
                      className="lp-link"
                      onClick={handleResendCode}
                      disabled={busy || resendCooldown > 0}
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                    </button>
                  </div>
                </div>
                <div className="lp-btn-row">
                  <button type="submit" className="lp-btn-primary" disabled={busy}>
                    {busy ? 'Verifying…' : 'Verify email'}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* Step 3 — Profile photo */}
          {step === 3 && (
            <>
              <div className="lp-form-header">
                <p className="lp-form-eyebrow">Step 3 of 4</p>
                <h2>Profile photo</h2>
                <p>Helps admins and your neighbors identify you</p>
              </div>
              <form onSubmit={step3Next} className="lp-form">
                <div className="lp-field">
                  <label>Upload a photo <span className="lp-field-hint">— optional</span></label>
                  <input
                    className="lp-input-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={pickAvatarFile}
                  />
                </div>
                {avatarPreview && (
                  <div className="lp-preview">
                    <img src={avatarPreview} alt="Profile preview" />
                  </div>
                )}
                <div className="lp-btn-row">
                  <button type="button" className="lp-btn-outline" onClick={skipPhoto}>Skip for now</button>
                  <button type="submit" className="lp-btn-primary">Continue</button>
                </div>
              </form>
            </>
          )}

          {/* Step 4 — Proof of residence */}
          {step === 4 && (
            <>
              <div className="lp-form-header">
                <p className="lp-form-eyebrow">Step 4 of 4</p>
                <h2>{applicationRole === 'staff' ? 'Official credentials' : 'Proof of residency'}</h2>
                <p>
                  {applicationRole === 'staff'
                    ? 'Required for an administrator to verify your official/staff application'
                    : 'Required to verify you live in Brgy. Ampayon'}
                </p>
              </div>
              <div className="lp-req-box">
                <strong>Accepted documents (clear, sharp photo or PDF)</strong>
                {applicationRole === 'staff'
                  ? 'Barangay staff ID · Appointment or designation letter · Other official document showing your role. Blurry, blank, or unrelated photos will be revoked.'
                  : 'Barangay Clearance · Certificate of Residency · Utility bill with your name and address · Government ID showing Brgy. Ampayon address. Blurry, blank, or unrelated photos will be revoked.'}
              </div>
              <form onSubmit={step4Submit} className="lp-form">
                <div className="lp-field">
                  <label>
                    {applicationRole === 'staff' ? 'Upload official proof' : 'Upload proof of residency'}
                    {' '}<span style={{ color: '#dc2626', fontWeight: 700 }}>*</span>
                  </label>
                  <input
                    className="lp-input-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={pickProofFile}
                    disabled={busy || proofChecking}
                    required
                  />
                </div>
                {proofChecking && (
                  <div className="lp-alert lp-alert-info" role="status">
                    <span className="lp-alert-icon">…</span>
                    <span>Checking photo clarity and document quality…</span>
                  </div>
                )}
                {proofNotice && (
                  <div className="lp-alert lp-alert-success" role="status">
                    <span className="lp-alert-icon">✓</span>
                    <span>{proofNotice}</span>
                  </div>
                )}
                {proofPreview && proofFile?.type?.startsWith('image') && (
                  <div className="lp-preview">
                    <img src={proofPreview} alt="Document preview" />
                  </div>
                )}
                {proofFile && !proofFile.type?.startsWith('image') && (
                  <div className="lp-alert lp-alert-info">
                    <span className="lp-alert-icon">i</span>
                    PDF selected: {proofFile.name}
                  </div>
                )}
                <div className="lp-btn-row">
                  <button type="button" className="lp-btn-outline" onClick={() => setStep(3)} disabled={busy || proofChecking}>Back</button>
                  <button type="submit" className="lp-btn-primary" disabled={busy || proofChecking || !proofFile}>
                    {busy ? 'Submitting…' : 'Submit registration'}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* Step 5 — Success */}
          {step === 5 && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 56, marginBottom: 20 }}>✓</div>
              <div className="lp-form-header" style={{ textAlign: 'center' }}>
                <p className="lp-form-eyebrow" style={{ textAlign: 'center' }}>Registration complete</p>
                <h2>Application submitted!</h2>
                <p>
                  {applicationRole === 'staff'
                    ? 'Your email is verified and your official credentials were submitted. An admin will review them before staff access is granted.'
                    : 'Your email is verified and your residency proof was submitted. An admin will verify your account within 1–2 business days.'}
                </p>
              </div>
              <button className="lp-btn-primary" onClick={goBack}>Back to Login</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* Left panel for Register (simpler version) */
function LeftPanelRegister({ requestedRole }) {
  return (
    <div className="lp-left">
      <div className="lp-rings">
        <div className="lp-ring" /><div className="lp-ring" />
        <div className="lp-ring" /><div className="lp-ring" />
      </div>
      <div className="lp-rings-bl" />
      <div className="lp-left-inner">
        <div className="lp-logo"><BrandMark /></div>
        <h1 className="lp-brand">Join BarangayFix</h1>
        <div className="lp-loc">
          <span className="lp-loc-dot" />
          Brgy. Ampayon · Butuan City · Agusan del Norte
        </div>
        <p className="lp-tagline">
          {requestedRole === 'staff'
            ? 'Barangay staff can apply for an account. An administrator will verify your official credentials before granting staff access.'
            : 'Residents can register to report local issues. An administrator will verify your proof of residency before activating your account.'}
        </p>
        <hr className="lp-panel-divider" />
        <div className="lp-req-box" style={{ background: 'rgba(245,158,11,.1)', borderColor: 'rgba(245,158,11,.25)', color: 'rgba(255,255,255,.8)', marginBottom: 0 }}>
          <strong style={{ color: '#fcd34d' }}>Why we verify?</strong>
          {requestedRole === 'staff'
            ? 'Staff accounts are kept pending until an administrator confirms the applicant is an authorized barangay official or employee.'
            : 'BarangayFix is a tool for real residents of Brgy. Ampayon. Verification keeps the platform trustworthy and ensures reports come from people who actually live here.'}
        </div>
      </div>
    </div>
  )
}

/* Step indicator component */
function StepIndicator({ current }) {
  const steps = ['Account', 'Verify', 'Photo', 'Proof']
  return (
    <div className="lp-steps" style={{ marginBottom: 24 }}>
      {steps.map((label, i) => {
        const n = i + 1
        const state = current > n ? 's-done' : current === n ? 's-active' : ''
        return (
          <Fragment key={n}>
            <div className={`lp-step-item ${state}`}>
              <span className="lp-step-num">{current > n ? '✓' : n}</span>
              {label}
            </div>
            {i < steps.length - 1 && (
              <div className={`lp-step-connector ${current > n ? 'sc-done' : ''}`} />
            )}
          </Fragment>
        )
      })}
    </div>
  )
}
