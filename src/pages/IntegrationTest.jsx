import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSession } from '../services/auth'
import {
  callIntegrationEndpoint,
  sendTestEmail,
  testWebhook as invokeWebhookTest,
} from '../services/integrations'

async function getSessionDetails() {
  const { data, error } = await getSession()
  if (error) throw error
  const session = data?.session
  if (!session?.access_token) throw new Error('No active session token. Please sign in again.')
  return { accessToken: session.access_token, userId: session.user.id }
}

function isSuccessful(output) {
  if (output?.steps) {
    return output.steps.every((step) => step.passed) && output.cleanup?.passed === true
  }
  return output?.response?.ok === true && output.response.body?.ok !== false
}

function getHttpStatusSummary(output) {
  if (output?.steps) {
    const statuses = output.steps
      .map((step) => step.requestResult?.response?.status)
      .filter((status) => status !== undefined)
    if (output.cleanup?.requestResult?.response?.status !== undefined) {
      statuses.push(output.cleanup.requestResult.response.status)
    }
    return statuses.map((status) => `HTTP ${status}`).join(' → ')
  }
  return output?.response?.status === undefined ? '' : `HTTP ${output.response.status}`
}

export default function IntegrationTest({ profile }) {
  const navigate = useNavigate()
  const [emailConfirmed, setEmailConfirmed] = useState(false)
  const [webhookConfirmed, setWebhookConfirmed] = useState(false)
  const [crudConfirmed, setCrudConfirmed] = useState(false)
  const [busyKey, setBusyKey] = useState('')
  const [results, setResults] = useState({})

  async function runTest(key, fn) {
    setBusyKey(key)
    const startedAt = new Date().toISOString()
    const startTime = performance.now()
    setResults((previous) => ({
      ...previous,
      [key]: { running: true, startedAt },
    }))

    try {
      const output = await fn()
      setResults((previous) => ({
        ...previous,
        [key]: {
          startedAt,
          completedAt: new Date().toISOString(),
          durationMs: Math.round(performance.now() - startTime),
          passed: isSuccessful(output),
          output,
        },
      }))
    } catch (err) {
      setResults((previous) => ({
        ...previous,
        [key]: {
          startedAt,
          completedAt: new Date().toISOString(),
          durationMs: Math.round(performance.now() - startTime),
          passed: false,
          error: err instanceof Error ? err.message : String(err),
        },
      }))
    } finally {
      setBusyKey('')
    }
  }

  function testThirdParty() {
    return runTest('third-party', async () => {
      const { accessToken } = await getSessionDetails()
      return sendTestEmail(accessToken)
    })
  }

  function testRest() {
    return runTest('rest', async () => {
      const { accessToken } = await getSessionDetails()
      return callIntegrationEndpoint(
        '/rest/v1/issues?select=id,title,status,created_at&limit=3',
        { accessToken },
      )
    })
  }

  function testRpc() {
    return runTest('rpc', async () => {
      const { accessToken } = await getSessionDetails()
      return callIntegrationEndpoint('/rest/v1/rpc/getDailySummary', {
        accessToken,
        method: 'POST',
        body: {},
      })
    })
  }

  function testWebhook() {
    return runTest('webhook', async () => {
      const { accessToken } = await getSessionDetails()
      return invokeWebhookTest(accessToken)
    })
  }

  function testCrud() {
    return runTest('crud', async () => {
      if (profile?.role !== 'admin') {
        throw new Error('The CRUD smoke test requires an administrator account.')
      }

      const { accessToken, userId } = await getSessionDetails()
      const testTitle = `BarangayFix integration test ${crypto.randomUUID()}`
      const updatedTitle = `${testTitle} updated`
      const collection = '/rest/v1/issues'
      const steps = []

      const createResult = await callIntegrationEndpoint(`${collection}?select=id,title,status`, {
        accessToken,
        method: 'POST',
        prefer: 'return=representation',
        body: {
          title: testTitle,
          description: 'Temporary integration test record; deleted automatically.',
          category: 'Other',
          location: 'Integration test only',
          user_id: userId,
          status: 'Pending',
        },
      })
      const createdRows = Array.isArray(createResult.response?.body)
        ? createResult.response.body
        : []
      let issueId = createdRows[0]?.id
      steps.push({
        operation: 'Create issue',
        passed: Boolean(createResult.response?.ok && issueId),
        expected: 'A new test issue row with an ID.',
        requestResult: createResult,
      })

      const readFilter = issueId
        ? `id=eq.${encodeURIComponent(issueId)}`
        : `user_id=eq.${encodeURIComponent(userId)}&title=eq.${encodeURIComponent(testTitle)}`
      const readResult = await callIntegrationEndpoint(
        `${collection}?select=id,title,status&${readFilter}&limit=1`,
        { accessToken },
      )
      const readRows = Array.isArray(readResult.response?.body)
        ? readResult.response.body
        : []
      const readRecord = readRows.find((row) => row.title === testTitle)
      if (!issueId && readRecord) issueId = readRecord.id
      steps.push({
        operation: 'Read issue',
        passed: Boolean(readResult.response?.ok && readRecord),
        expected: 'The created test issue with its original title.',
        requestResult: readResult,
      })

      let updateResult = null
      if (issueId) {
        updateResult = await callIntegrationEndpoint(
          `${collection}?id=eq.${encodeURIComponent(issueId)}&user_id=eq.${encodeURIComponent(userId)}&select=id,title`,
          {
            accessToken,
            method: 'PATCH',
            prefer: 'return=representation',
            body: { title: updatedTitle },
          },
        )
      }
      const updatedRows = Array.isArray(updateResult?.response?.body)
        ? updateResult.response.body
        : []
      steps.push({
        operation: 'Update issue',
        passed: Boolean(updateResult?.response?.ok && updatedRows.some((row) => row.title === updatedTitle)),
        expected: 'The test issue title changed in the database.',
        ...(updateResult ? { requestResult: updateResult } : { skipped: 'No issue ID was returned or found.' }),
      })

      const cleanupFilter = issueId
        ? `id=eq.${encodeURIComponent(issueId)}&user_id=eq.${encodeURIComponent(userId)}`
        : `user_id=eq.${encodeURIComponent(userId)}&title=eq.${encodeURIComponent(testTitle)}`
      const cleanupResult = await callIntegrationEndpoint(
        `${collection}?${cleanupFilter}&select=id`,
        {
          accessToken,
          method: 'DELETE',
          prefer: 'return=representation',
        },
      )
      const deletedRows = Array.isArray(cleanupResult.response?.body)
        ? cleanupResult.response.body
        : []
      const cleanupPassed = Boolean(
        cleanupResult.response?.ok
        && (issueId
          ? deletedRows.some((row) => row.id === issueId)
          : createResult.response?.ok
            ? deletedRows.length > 0
            : deletedRows.length === 0),
      )

      return {
        testTitle,
        steps,
        cleanup: {
          operation: 'Delete temporary issue',
          passed: cleanupPassed,
          requestResult: cleanupResult,
        },
        manualCleanupRequired: Boolean(createResult.response?.ok && !cleanupPassed),
      }
    })
  }

  const tests = [
    {
      key: 'third-party',
      label: 'Resend email',
      description: 'Sends one real test email to the signed-in account.',
      confirmation: {
        checked: emailConfirmed,
        onChange: setEmailConfirmed,
        label: 'I understand this sends a real email to my account.',
      },
      run: testThirdParty,
    },
    {
      key: 'rest',
      label: 'PostgREST read',
      description: 'Reads up to three issue rows allowed by the active account’s RLS policies.',
      run: testRest,
    },
    {
      key: 'crud',
      label: 'PostgREST CRUD smoke test',
      description: 'Creates, reads, updates, then deletes a uniquely named temporary issue. Admin account only.',
      confirmation: {
        checked: crudConfirmed,
        onChange: setCrudConfirmed,
        label: 'I understand this writes and deletes a test row; its database trigger may send email. Use a test project.',
      },
      run: testCrud,
      disabled: profile?.role !== 'admin',
      disabledNote: 'Use an administrator test account for temporary CRUD verification.',
    },
    {
      key: 'rpc',
      label: 'Admin daily-summary RPC',
      description: 'Calls getDailySummary, which returns administrative statistics to approved administrators only.',
      run: testRpc,
      disabled: profile?.role !== 'admin',
      disabledNote: 'Approved administrator access is required for daily-summary statistics.',
    },
    {
      key: 'webhook',
      label: 'Issue-created webhook',
      description: 'Calls the authenticated test wrapper, which forwards a synthetic event to issue-created-webhook.',
      confirmation: {
        checked: webhookConfirmed,
        onChange: setWebhookConfirmed,
        label: 'I understand this may send real email to approved officials. Use a test project.',
      },
      run: testWebhook,
    },
  ]

  return (
    <main className="integration-test">
      <header className="integration-test-header">
        <div>
          <h1>Integration Test</h1>
          <p>Each result records the actual request, HTTP response, timestamp, and duration.</p>
        </div>
        <button type="button" className="button button-outline" onClick={() => navigate(-1)}>
          Back
        </button>
      </header>

      <div className="integration-test-list">
        {tests.map((test) => {
          const result = results[test.key]
          const requiresConfirmation = test.confirmation && !test.confirmation.checked

          return (
            <section key={test.key} className="integration-test-card">
              <div className="integration-test-card-heading">
                <div>
                  <h2>{test.label}</h2>
                  <p>{test.description}</p>
                </div>
                {result && !result.running && (
                  <strong className={result.passed ? 'integration-passed' : 'integration-failed'}>
                    {result.passed ? 'Passed' : 'Failed'}
                  </strong>
                )}
              </div>
              {test.confirmation && (
                <label className="integration-confirmation">
                  <input
                    type="checkbox"
                    checked={test.confirmation.checked}
                    onChange={(event) => test.confirmation.onChange(event.target.checked)}
                  />
                  <span>{test.confirmation.label}</span>
                </label>
              )}
              <button
                type="button"
                className="button button-primary"
                onClick={test.run}
                disabled={Boolean(busyKey) || requiresConfirmation || test.disabled}
              >
                {busyKey === test.key ? 'Calling…' : `Run ${test.label}`}
              </button>

              {test.disabled && (
                <p className="integration-note" role="note">
                  {test.disabledNote}
                </p>
              )}
              {result?.running && <p className="integration-progress" role="status">Request in progress…</p>}
              {result && !result.running && (
                <div className="integration-result" role={result.passed ? 'status' : 'alert'}>
                  <p>
                    <strong>{result.passed ? 'Passed' : 'Failed'}</strong>
                    {getHttpStatusSummary(result.output) && ` · ${getHttpStatusSummary(result.output)}`}
                  </p>
                  <p>Started: {result.startedAt}</p>
                  <p>Completed: {result.completedAt}</p>
                  <p>Duration: {result.durationMs} ms</p>
                  {result.error && <p className="integration-failed">{result.error}</p>}
                  <pre>{JSON.stringify(result.output ?? { error: result.error }, null, 2)}</pre>
                </div>
              )}
            </section>
          )
        })}
      </div>
    </main>
  )
}
