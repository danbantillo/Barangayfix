import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function statusResponse(status: number) {
  return new Response(null, { status, headers: corsHeaders })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return statusResponse(204)
  }
  if (req.method !== 'POST') {
    return statusResponse(405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Test-webhook Supabase configuration is incomplete')
    return statusResponse(500)
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : ''
  if (!token) {
    return statusResponse(401)
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: userData, error: userError } = await supabase.auth.getUser(token)
  if (userError || !userData.user) {
    console.error('Could not validate test-webhook caller JWT:', userError)
    return statusResponse(401)
  }

  const { data: isOfficial, error: roleError } = await supabase.rpc('is_official')
  if (roleError) {
    console.error('Could not verify test-webhook caller role:', roleError)
    return statusResponse(500)
  }
  if (!isOfficial) {
    return statusResponse(403)
  }

  const webhookSecret = Deno.env.get('WEBHOOK_SECRET')
  if (!webhookSecret) {
    console.error('WEBHOOK_SECRET is not configured')
    return statusResponse(500)
  }

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/issue-created-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': webhookSecret,
      },
      body: JSON.stringify({
        type: 'INSERT',
        table: 'issues',
        record: {
          id: 'integration-test',
          title: 'Integration test issue ping',
          category: 'Test',
          location: 'Brgy. Ampayon',
        },
      }),
    })
    return statusResponse(response.status)
  } catch (error) {
    console.error('Could not call issue-created webhook:', error)
    return statusResponse(502)
  }
})
