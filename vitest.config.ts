import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/*.integration.test.ts'],
    env: {
      NODE_ENV: 'test',
      PORT: '3001',
      DATABASE_URL: 'postgresql://test:test@localhost:5433/test?schema=public',
      FRONTEND_URL: 'http://localhost:5173',
      DEFAULT_CURRENCY: 'BRL',
      SESSION_SECRET: 'test-session-secret-with-at-least-32-characters',
      REDIS_URL: 'redis://localhost:6380',
      JOBS_ENABLED: 'false',
    },
  },
})
