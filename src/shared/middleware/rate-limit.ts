import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { ERROR_CODES } from '../errors/app-error.ts'
import { errorResponse } from '../http/response.ts'
import type { AppEnv } from '../types/hono.ts'

const MAX_TRACKED_KEYS = 10_000

interface Counter {
  count: number
  resetAt: number
}

export interface RateLimitOptions {
  scope: string
  max: number
  windowMs: number
  enabled?: boolean
  trustProxy?: boolean
  now?: () => number
}

export function getClientIp(c: Context<AppEnv>, trustProxy = false): string {
  const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
  const realIp = c.req.header('x-real-ip')?.trim()

  if (trustProxy) {
    return forwarded ?? realIp ?? socketAddress(c)
  }

  const address = socketAddress(c)
  if (address !== 'unknown') {
    return address
  }

  return forwarded ?? realIp ?? 'unknown'
}

function socketAddress(c: Context<AppEnv>): string {
  try {
    return getConnInfo(c).remote.address ?? 'unknown'
  } catch {
    return 'unknown'
  }
}

export function createRateLimiter({
  scope,
  max,
  windowMs,
  enabled = true,
  trustProxy = false,
  now = Date.now,
}: RateLimitOptions) {
  const counters = new Map<string, Counter>()

  function cleanup(nowMs: number) {
    for (const [key, counter] of counters) {
      if (counter.resetAt <= nowMs) {
        counters.delete(key)
      }
    }
  }

  return createMiddleware<AppEnv>(async (c, next) => {
    if (!enabled) {
      return next()
    }

    const nowMs = now()
    const key = `${scope}:${getClientIp(c, trustProxy)}`
    let counter = counters.get(key)

    if (!counter || counter.resetAt <= nowMs) {
      if (counters.size >= MAX_TRACKED_KEYS) {
        cleanup(nowMs)

        while (counters.size >= MAX_TRACKED_KEYS) {
          const oldestKey = counters.keys().next().value
          if (oldestKey === undefined) {
            break
          }
          counters.delete(oldestKey)
        }
      }

      counter = { count: 0, resetAt: nowMs + windowMs }
      counters.set(key, counter)
    }

    if (counter.count >= max) {
      const retryAfter = Math.max(1, Math.ceil((counter.resetAt - nowMs) / 1000))
      c.header('Retry-After', String(retryAfter))
      c.header('RateLimit-Limit', String(max))
      c.header('RateLimit-Remaining', '0')
      c.header('RateLimit-Reset', String(Math.ceil(counter.resetAt / 1000)))

      return c.json(
        errorResponse(ERROR_CODES.RATE_LIMITED, 'Too many requests. Try again later.'),
        429,
      )
    }

    counter.count += 1

    c.header('RateLimit-Limit', String(max))
    c.header('RateLimit-Remaining', String(Math.max(0, max - counter.count)))
    c.header('RateLimit-Reset', String(Math.ceil(counter.resetAt / 1000)))

    return next()
  })
}
