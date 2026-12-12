export type ReadinessStatus = 'ok' | 'down' | 'skipped'

export interface ReadinessChecks {
  database: ReadinessStatus
  redis: ReadinessStatus
}

export interface ReadinessResult {
  ready: boolean
  checks: ReadinessChecks
  checkedAt: string
}

export interface ReadinessService {
  check(): Promise<ReadinessResult>
}

export interface ReadinessServiceDeps {
  databasePing: () => Promise<unknown>
  redisPing?: () => Promise<unknown>
  timeoutMs?: number
  now?: () => number
}

async function probe(
  ping: () => Promise<unknown>,
  timeoutMs: number,
): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined

  try {
    await Promise.race([
      ping(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Readiness probe timed out')),
          timeoutMs,
        )
      }),
    ])
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export function createReadinessService({
  databasePing,
  redisPing,
  timeoutMs = 2_000,
  now = Date.now,
}: ReadinessServiceDeps): ReadinessService {
  return {
    async check() {
      const [databaseOk, redisOk] = await Promise.all([
        probe(databasePing, timeoutMs),
        redisPing ? probe(redisPing, timeoutMs) : Promise.resolve(null),
      ])

      const checks: ReadinessChecks = {
        database: databaseOk ? 'ok' : 'down',
        redis: redisOk === null ? 'skipped' : redisOk ? 'ok' : 'down',
      }

      return {
        ready: databaseOk && (redisOk === null || redisOk),
        checks,
        checkedAt: new Date(now()).toISOString(),
      }
    },
  }
}
