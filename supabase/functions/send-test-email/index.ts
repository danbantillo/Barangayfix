import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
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

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: '[BarangayFix] Test email',
        html: '<h2>BarangayFix test email</h2><p>This email was sent through the Resend integration test.</p>',
      }),
    })

    if (!response.ok) {
      console.error('Resend rejected test email:', response.status)
      return jsonResponse({ error: 'Something went wrong' }, 502)
    }

    return jsonResponse({ ok: true, message: 'Test email sent' })
  } catch (error) {
    console.error('Could not send test email:', error)
    return jsonResponse({ error: 'Something went wrong' }, 502)
  }
})
