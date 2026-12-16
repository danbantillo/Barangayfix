import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const MAX_RETRIES = 3
const REQUEST_TIMEOUT_MS = 5000
const MAX_TITLE_LEN = 150
const MAX_DESC_LEN = 2000
const MAX_CATEGORY_LEN = 50
const MAX_LOCATION_LEN = 300
const encoder = new TextEncoder()

async function safeEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ])
  const bytesA = new Uint8Array(hashA)
  const bytesB = new Uint8Array(hashB)
  let diff = 0
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i]
  }
  return diff === 0 && a.length === b.length
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function sanitizeHeaderText(value: string): string {
  return value.replace(/[\r\n\u0000-\u001F\u007F]+/g, ' ').trim()
}

function readOptionalString(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return undefined
  return trimmed.slice(0, maxLength)
}

function parseIssueId(value: unknown): string | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? String(value) : null
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return /^[A-Za-z0-9_-]{1,64}$/.test(trimmed) ? trimmed : null
  }
  return null
}

class NonRetryableError extends Error { }

async function sendNotificationEmail({
  apiKey,
  fromEmail,
  recipients,
  issue,
}: {
  apiKey: string
  fromEmail: string
  recipients: string[]
  issue: {
    id: string
    title: string
    description?: string
    category: string
    location: string
  }
}) {
  const safeSubjectTitle = sanitizeHeaderText(issue.title)
  const descriptionBlock = issue.description
    ? `<p><strong>Description:</strong> ${escapeHtml(issue.description)}</p>`
    : ''

  const payload = {
    from: fromEmail,
    to: recipients,
    subject: `[BarangayFix] New issue #${sanitizeHeaderText(issue.id)}: ${safeSubjectTitle}`,
    html: `
      <h2>New BarangayFix Issue Reported</h2>
      <p><strong>Title:</strong> ${escapeHtml(issue.title)}</p>
      ${descriptionBlock}
      <p><strong>Category:</strong> ${escapeHtml(issue.category)}</p>
      <p><strong>Location:</strong> ${escapeHtml(issue.location)}</p>
      <p>Sign in to BarangayFix to inspect and assign this report.</p>
    `,
  }

  let lastError: Error | null = null

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })

      if (response.ok) {
        return await response.json()
      }

      const bodyText = await response.text()
      // Retry only on transient rate-limit or 5xx responses
      if (response.status !== 429 && response.status < 500) {
        throw new NonRetryableError(`Email API rejected request (${response.status}): ${bodyText}`)
      }
      lastError = new Error(`Email API temporary error (${response.status}): ${bodyText}`)
    } catch (err) {
      lastError = err instanceof NonRetryableError ? err : new Error('Unknown email request error')
    }

    if (attempt < MAX_RETRIES) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 500))
    }
  }

  throw lastError ?? new Error('Failed to send notification email.')
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  const expectedSecret = Deno.env.get('WEBHOOK_SECRET')
  if (!expectedSecret) {
    console.error('WEBHOOK_SECRET is not configured')
    return Response.json({ error: 'Webhook is not configured' }, { status: 500 })
  }

  const providedSecret = req.headers.get('x-webhook-secret') ?? ''
  if (!providedSecret || !(await safeEqual(providedSecret, expectedSecret))) {
    return Response.json({ error: 'Unauthorized: invalid or missing webhook secret' }, { status: 401 })
  }

  let body: {
    type?: unknown
    table?: unknown
    schema?: unknown
    record?: Record<string, unknown>
  }
  try {
    const parsed = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return Response.json({ error: 'Invalid JSON payload' }, { status: 400 })
    }
    body = parsed as typeof body
  } catch {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  if (
    body.type !== 'INSERT' ||
    body.table !== 'issues' ||
    (body.schema !== undefined && body.schema !== 'public') ||
    !body.record ||
    typeof body.record !== 'object' ||
    Array.isArray(body.record)
  ) {
    return Response.json({ error: 'Expected an issues INSERT webhook payload' }, { status: 400 })
  }

  const issueId = parseIssueId(body.record.id)
  const title = readOptionalString(body.record.title, MAX_TITLE_LEN)
  const description = readOptionalString(body.record.description, MAX_DESC_LEN)
  const category = readOptionalString(body.record.category, MAX_CATEGORY_LEN)
  const location = readOptionalString(body.record.location, MAX_LOCATION_LEN)

  if (
    !issueId ||
    !title ||
    description === null ||
    category === null ||
    location === null
  ) {
    return Response.json({ error: 'Invalid issue record fields' }, { status: 400 })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  const fromEmail = Deno.env.get('NOTIFY_FROM_EMAIL') || 'BarangayFix <onboarding@resend.dev>'

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
    return Response.json({ error: 'Server configuration error' }, { status: 500 })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey)
  const { data: officials, error: officialsError } = await adminClient
    .from('profiles')
    .select('email')
    .in('role', ['admin', 'staff'])
    .eq('verification_status', 'approved')
    .not('email', 'is', null)

  if (officialsError) {
    console.error('Could not load official emails:', officialsError)
    return Response.json({ error: 'Could not look up recipients' }, { status: 500 })
  }

  const recipients = (officials ?? [])
    .map((row) => row.email?.trim())
    .filter((email): email is string => Boolean(email))

  if (recipients.length === 0) {
    return Response.json({ ok: true, delivered: 0, message: 'No approved officials with email addresses found.' })
  }

  if (!resendApiKey) {
    console.error('RESEND_API_KEY is not configured; cannot send email notification')
    return Response.json(
      { ok: false, message: 'Email service is temporarily unavailable; report was still saved.' },
      { status: 503 },
    )
  }

  try {
    const emailResult = await sendNotificationEmail({
      apiKey: resendApiKey,
      fromEmail,
      recipients,
      issue: {
        id: issueId,
        title,
        description: description ?? undefined,
        category: category ?? 'Uncategorized',
        location: location ?? 'Brgy. Ampayon',
      },
    })

    return Response.json({
      ok: true,
      delivered: recipients.length,
      emailId: emailResult?.id ?? null,
    })
  } catch (err) {
    console.error('Webhook email delivery failed:', err)
    return Response.json(
      { ok: false, message: 'Could not send notification email right now.' },
      { status: 502 },
    )
  }
})
