import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Test-webhook Supabase configuration is incomplete')
    return jsonResponse({ ok: false, error: 'Test webhook is not configured' }, 500)
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : ''
  if (!token) {
    return jsonResponse({ ok: false, error: 'Authentication required' }, 401)
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: userData, error: userError } = await supabase.auth.getUser(token)
  if (userError || !userData.user) {
    console.error('Could not validate test-webhook caller JWT:', userError)
    return jsonResponse({ ok: false, error: 'Session is invalid or expired' }, 401)
  }

  const { data: isOfficial, error: roleError } = await supabase.rpc('is_official')
  if (roleError) {
    console.error('Could not verify test-webhook caller role:', roleError)
    return jsonResponse({ ok: false, error: 'Could not verify official role' }, 500)
  }
  if (!isOfficial) {
    return jsonResponse({ ok: false, error: 'Approved official access required' }, 403)
  }

  const webhookSecret = Deno.env.get('WEBHOOK_SECRET')
  if (!webhookSecret) {
    console.error('WEBHOOK_SECRET is not configured')
    return jsonResponse({ ok: false, error: 'Webhook secret is not configured' }, 500)
  }

  const targetUrl = `${supabaseUrl}/functions/v1/issue-created-webhook`
  const payload = {
    type: 'INSERT',
    table: 'issues',
    record: {
      id: 'integration-test',
      title: 'Integration test issue ping',
      category: 'Test',
      location: 'Brgy. Ampayon',
    },
  }
  const requestDetails = {
    method: 'POST',
    url: targetUrl,
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': '[redacted]',
    },
    body: payload,
  }

  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': webhookSecret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    })
    const responseText = await response.text()
    let responseBody: unknown = responseText
    try {
      responseBody = responseText ? JSON.parse(responseText) : null
    } catch {
      responseBody = responseText
    }
    if (typeof responseBody === 'string' && responseBody.length > 8192) {
      responseBody = `${responseBody.slice(0, 8192)}… [truncated]`
    }
    const downstreamOk = typeof responseBody === 'object'
      && responseBody !== null
      && 'ok' in responseBody
      ? (responseBody as { ok?: unknown }).ok !== false
      : response.ok

    return jsonResponse({
      ok: response.ok && downstreamOk,
      request: requestDetails,
      response: {
        status: response.status,
        statusText: response.statusText,
        body: responseBody,
      },
    }, response.status)
  } catch (error) {
    console.error('Could not call issue-created webhook:', error)
    return jsonResponse({
      ok: false,
      request: requestDetails,
      response: null,
      error: error instanceof Error ? error.message : 'Webhook request failed',
    }, 502)
  }
})
