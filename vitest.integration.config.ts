import { defineConfig } from 'vitest/config'

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://jew:jew_dev_password@localhost:5433/jew_test?schema=public'
const redisUrl = process.env.TEST_REDIS_URL ?? 'redis://localhost:6380'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.integration.test.ts'],
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      PORT: '3002',
      DATABASE_URL: databaseUrl,
      FRONTEND_URL: 'http://localhost:5173',
      DEFAULT_CURRENCY: 'BRL',
      SESSION_SECRET: 'test-session-secret-with-at-least-32-characters',
      REDIS_URL: redisUrl,
    },
  },
})
