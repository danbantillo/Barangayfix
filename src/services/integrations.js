const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

function parseResponseBody(text) {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export async function callIntegrationEndpoint(path, {
  accessToken,
  method = 'GET',
  body,
  prefer,
} = {}) {
  if (!accessToken) throw new Error('No active session token. Please sign in again.')
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase client configuration is missing. Check the VITE_* environment variables.')
  }

  const projectUrl = new URL(supabaseUrl)
  const targetUrl = new URL(path, `${projectUrl.origin}/`)
  if (
    targetUrl.origin !== projectUrl.origin
    || !/^\/(?:rest|functions)\/v1\//.test(targetUrl.pathname)
  ) {
    throw new Error('Unsupported integration endpoint.')
  }

  const headers = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${accessToken}`,
  }
  const displayedHeaders = {
    apikey: '[redacted]',
    Authorization: 'Bearer [redacted session token]',
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    displayedHeaders['Content-Type'] = 'application/json'
  }
  if (prefer) {
    headers.Prefer = prefer
    displayedHeaders.Prefer = prefer
  }

  const request = {
    method,
    url: targetUrl.toString(),
    headers: displayedHeaders,
    ...(body === undefined ? {} : { body }),
  }
  const startedAt = new Date().toISOString()
  const startTime = performance.now()

  try {
    const response = await fetch(targetUrl, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15000),
    })
    const text = await response.text()
    const completedAt = new Date().toISOString()

    return {
      request,
      startedAt,
      completedAt,
      durationMs: Math.round(performance.now() - startTime),
      response: {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        contentType: response.headers.get('content-type'),
        body: parseResponseBody(text),
      },
    }
  } catch (error) {
    return {
      request,
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Math.round(performance.now() - startTime),
      response: null,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

export function sendTestEmail(accessToken) {
  return callIntegrationEndpoint('/functions/v1/send-test-email', {
    accessToken,
    method: 'POST',
    body: {},
  })
}

export function testWebhook(accessToken) {
  return callIntegrationEndpoint('/functions/v1/test-webhook', {
    accessToken,
    method: 'POST',
    body: {},
  })
}
