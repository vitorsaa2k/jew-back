import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { env } from './config/env.ts'
import { connectDatabase, disconnectDatabase } from './shared/database/prisma.ts'

const app = createApp()

try {
  await connectDatabase()
  console.log('Database connection established')
} catch (error) {
  console.error(
    'Failed to connect to the database. Check DATABASE_URL and that PostgreSQL is running.',
    error,
  )
  process.exit(1)
}

const server = serve(
  {
    fetch: app.fetch,
    port: env.PORT,
  },
  (info) => {
    console.log(`Server listening on http://localhost:${info.port} (${env.NODE_ENV})`)
  },
)

let shuttingDown = false

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) {
    return
  }

  shuttingDown = true
  console.log(`Received ${signal}. Shutting down...`)

  const forceExit = setTimeout(() => {
    console.error('Graceful shutdown timed out. Forcing exit.')
    process.exit(1)
  }, 10_000)
  forceExit.unref()

  server.close((serverError) => {
    void (async () => {
      if (serverError) {
        console.error('Error while closing the HTTP server', serverError)
      }

      try {
        await disconnectDatabase()
      } catch (databaseError) {
        console.error('Error while disconnecting the database', databaseError)
      }

      clearTimeout(forceExit)
      process.exit(serverError ? 1 : 0)
    })()
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
