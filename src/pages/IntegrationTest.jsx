import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export default function IntegrationTest({ user }) {
  const navigate = useNavigate()
  const [otpEmail, setOtpEmail] = useState(user?.email || '')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [busyKey, setBusyKey] = useState('')
  const [results, setResults] = useState({})

  async function getAccessToken() {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    const token = data.session?.access_token
    if (!token) throw new Error('No active session token. Please sign in again.')
    return token
  }

  async function runTest(key, fn) {
    setBusyKey(key)
    try {
      const output = await fn()
      setResults((prev) => ({ ...prev, [key]: output }))
    } catch (err) {
      setResults((prev) => ({
        ...prev,
        [key]: { error: err instanceof Error ? err.message : String(err) },
      }))
    } finally {
      setBusyKey('')
    }
  }

  async function readRawResponse(response) {
    const text = await response.text()
    try {
      return { status: response.status, body: JSON.parse(text) }
    } catch {
      return { status: response.status, body: text }
    }
  }

  function testThirdPartyOtp() {
    return runTest('otp', async () => {
      const targetEmail = otpEmail.trim()
      if (!targetEmail) throw new Error('Enter an email address first.')
      const { data, error } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: { shouldCreateUser: false },
      })
      return { data, error }
    })
  }

  function testRest() {
    return runTest('rest', async () => {
      const token = await getAccessToken()
      const response = await fetch(
        `${supabaseUrl}/rest/v1/issues?select=id,title,status,created_at&limit=3`,
        {
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${token}`,
          },
        },
      )
      return readRawResponse(response)
    })
  }

  function testRpc() {
    return runTest('rpc', async () => {
      const token = await getAccessToken()
      const response = await fetch(`${supabaseUrl}/rest/v1/rpc/getDailySummary`, {
        method: 'POST',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      })
      return readRawResponse(response)
    })
  }

  function testGraphql() {
    return runTest('graphql', async () => {
      const token = await getAccessToken()
      const query = `
        query {
          issuesCollection(first: 3) {
            edges {
              node {
                id
                title
                status
              }
            }
          }
        }
      `
      const response = await fetch(`${supabaseUrl}/graphql/v1`, {
        method: 'POST',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      })
      return readRawResponse(response)
    })
  }

  function testWebhook() {
    return runTest('webhook', async () => {
      const headers = { 'Content-Type': 'application/json' }
      if (webhookSecret.trim()) {
        headers['x-webhook-secret'] = webhookSecret.trim()
      }

      const response = await fetch(`${supabaseUrl}/functions/v1/issue-created-webhook`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type: 'INSERT',
          table: 'issues',
          record: {
            id: 0,
            title: 'Integration test issue ping',
            category: 'Test',
            location: 'Brgy. Ampayon',
          },
        }),
      })
      return readRawResponse(response)
    })
  }

  const tests = [
    { key: 'otp', label: 'Third-party (email OTP)', run: testThirdPartyOtp },
    { key: 'rest', label: 'REST', run: testRest },
    { key: 'rpc', label: 'RPC', run: testRpc },
    { key: 'graphql', label: 'GraphQL', run: testGraphql },
    { key: 'webhook', label: 'Webhook', run: testWebhook },
  ]

  return (
    <main style={{ maxWidth: 760, margin: '32px auto', padding: '0 16px', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ fontSize: 24, margin: 0 }}>Integration Test</h1>
        <button type="button" onClick={() => navigate(-1)} style={{ padding: '6px 12px' }}>
          Back
        </button>
      </div>

      <div style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
        <label style={{ display: 'grid', gap: 4 }}>
          <span>Email for OTP test</span>
          <input
            type="email"
            value={otpEmail}
            onChange={(e) => setOtpEmail(e.target.value)}
            placeholder="user@email.com"
            style={{ padding: 8, border: '1px solid #cbd5e1', borderRadius: 4 }}
          />
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span>Webhook secret header (optional — leave blank to test 401)</span>
          <input
            type="password"
            value={webhookSecret}
            onChange={(e) => setWebhookSecret(e.target.value)}
            placeholder="x-webhook-secret"
            style={{ padding: 8, border: '1px solid #cbd5e1', borderRadius: 4 }}
          />
        </label>
      </div>

      <div style={{ display: 'grid', gap: 16 }}>
        {tests.map((item) => (
          <section key={item.key} style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: 12 }}>
            <button
              type="button"
              onClick={item.run}
              disabled={busyKey === item.key}
              style={{ padding: '8px 14px', fontWeight: 600 }}
            >
              {busyKey === item.key ? 'Calling…' : item.label}
            </button>

            {results[item.key] !== undefined && (
              <pre
                style={{
                  marginTop: 10,
                  padding: 10,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 4,
                  overflowX: 'auto',
                  fontSize: 12,
                }}
              >
                {JSON.stringify(results[item.key], null, 2)}
              </pre>
            )}
          </section>
        ))}
      </div>
    </main>
  )
}
