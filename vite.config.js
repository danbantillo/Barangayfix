import { Buffer } from 'node:buffer'
import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

function isServiceRoleKey(value) {
  if (value.startsWith('sb_secret_')) return true

  const payload = value.split('.')[1]
  if (!payload) return false

  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role === 'service_role'
  } catch {
    return false
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const unsafePublicVariable = Object.entries(env).find(([name, value]) =>
    name.startsWith('VITE_') &&
    (/(SERVICE_ROLE|SECRET|PRIVATE_KEY)/i.test(name) || isServiceRoleKey(value)),
  )

  if (unsafePublicVariable) {
    throw new Error(
      `Refusing to expose privileged environment variable "${unsafePublicVariable[0]}". Keep secrets server-side.`,
    )
  }

  return {
    plugins: [react()],
    build: {
      sourcemap: false,
    },
    server: {
      host: '127.0.0.1',
    },
    preview: {
      host: '127.0.0.1',
    },
  }
})
