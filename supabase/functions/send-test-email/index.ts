import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const RESEND_MAX_RETRIES = 2
const RESEND_TIMEOUT_MS = 8_000
const RESEND_RETRY_DELAY_MS = 500

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  })
}

async function getProviderResult(response: Response) {
  const text = await response.text()
  let parsed: unknown = text
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = text
  }

  if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
    const body = parsed as Record<string, unknown>
    return {
      status: response.status,
      statusText: response.statusText,
      body: {
        ...(typeof body.id === 'string' ? { id: body.id } : {}),
        ...(typeof body.name === 'string' ? { name: body.name } : {}),
        ...(typeof body.message === 'string' ? { message: body.message } : {}),
      },
    }
  }
  return {
    status: response.status,
    statusText: response.statusText,
    body: typeof parsed === 'string' ? parsed.slice(0, 2000) : parsed,
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Something went wrong' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  const fromEmail = Deno.env.get('NOTIFY_FROM_EMAIL') || 'BarangayFix <onboarding@resend.dev>'

  if (!supabaseUrl || !supabaseAnonKey || !resendApiKey) {
    console.error('Send-test-email configuration is incomplete')
    return jsonResponse({ error: 'Something went wrong' }, 500)
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : ''

  if (!token) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data, error } = await supabase.auth.getUser(token)

  if (error || !data.user) {
    console.error('Could not validate caller JWT:', error)
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  const email = data.user.email?.trim()
  if (!email) {
    console.error('Authenticated user has no email address')
    return jsonResponse({ error: 'Something went wrong' }, 400)
  }

  const { data: allowed, error: rateLimitError } = await supabase.rpc('consume_email_test_rate_limit')
  if (rateLimitError) {
    console.error('Could not reserve the persistent email-test rate limit:', rateLimitError)
    return jsonResponse({ ok: false, error: 'Could not verify the email-test rate limit' }, 500)
  }
  if (!allowed) {
    return jsonResponse(
      { ok: false, error: 'Please wait at least 60 seconds before sending another test email.', retryAfterSeconds: 60 },
      429,
      { 'Retry-After': '60' },
    )
  }

  const emailPayload = {
    from: fromEmail,
    to: [email],
    subject: '[BarangayFix] Test email',
    html: '<h2>BarangayFix test email</h2><p>This email was sent through the Resend integration test.</p>',
  }
  const providerRequest = {
    method: 'POST',
    url: 'https://api.resend.com/emails',
    headers: {
      Authorization: 'Bearer [redacted]',
      'Content-Type': 'application/json',
    },
    body: {
      ...emailPayload,
      to: ['[redacted signed-in account email]'],
    },
  }

  try {
    let response: Response | null = null
    let lastError: unknown
    for (let attempt = 1; attempt <= RESEND_MAX_RETRIES + 1; attempt += 1) {
      response = null
      try {
        response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(emailPayload),
          signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
        })
      } catch (error) {
        lastError = error
      }

      if (response?.ok || (response && response.status < 500)) break
      if (response) lastError = new Error(`Resend returned ${response.status}`)
      if (attempt <= RESEND_MAX_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, RESEND_RETRY_DELAY_MS))
      }
    }

    if (!response?.ok) {
      console.error(
        'Could not send test email:',
        response ? `Resend returned ${response.status}` : lastError,
      )
      return jsonResponse({
        ok: false,
        error: response ? 'Resend rejected the test email' : 'Could not reach Resend',
        provider: {
          request: providerRequest,
          response: response ? await getProviderResult(response) : null,
          ...(
            response
              ? {}
              : { error: lastError instanceof Error ? lastError.message : 'Network request failed' }
          ),
        },
      }, 502)
    }

    return jsonResponse({
      ok: true,
      message: 'Test email sent',
      provider: {
        request: providerRequest,
        response: await getProviderResult(response),
      },
    })
  } catch (error) {
    console.error('Could not send test email:', error)
    return jsonResponse({ error: 'Something went wrong' }, 502)
  }
})
