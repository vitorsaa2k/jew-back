import type { Context } from 'hono'
import { deleteCookie, setCookie } from 'hono/cookie'
import { env } from '../../config/env.ts'

export type SessionCookieSameSite = 'lax' | 'strict' | 'none'

export interface SessionCookieConfig {
  name: string
  secure: boolean
  sameSite: SessionCookieSameSite
  domain?: string
  maxAge: number
}

export interface SessionCookieConfigInput {
  nodeEnv: 'development' | 'test' | 'production'
  ttlDays: number
  name: string
  sameSite: SessionCookieSameSite
  secureOverride?: boolean
  domain?: string
}

export function buildSessionCookieConfig(input: SessionCookieConfigInput): SessionCookieConfig {
  return {
    name: input.name,
    secure: input.secureOverride ?? input.nodeEnv === 'production',
    sameSite: input.sameSite,
    ...(input.domain ? { domain: input.domain } : {}),
    maxAge: input.ttlDays * 24 * 60 * 60,
  }
}

export function getSessionCookieConfig(): SessionCookieConfig {
  return buildSessionCookieConfig({
    nodeEnv: env.NODE_ENV,
    ttlDays: env.SESSION_TTL_DAYS,
    name: env.SESSION_COOKIE_NAME,
    sameSite: env.SESSION_COOKIE_SAME_SITE,
    secureOverride: env.SESSION_COOKIE_SECURE,
    domain: env.SESSION_COOKIE_DOMAIN,
  })
}

export function setSessionCookie(c: Context, token: string): void {
  const config = getSessionCookieConfig()

  setCookie(c, config.name, token, {
    httpOnly: true,
    secure: config.secure,
    sameSite: config.sameSite,
    path: '/',
    maxAge: config.maxAge,
    ...(config.domain ? { domain: config.domain } : {}),
  })
}

export function clearSessionCookie(c: Context): void {
  const config = getSessionCookieConfig()

  deleteCookie(c, config.name, {
    secure: config.secure,
    sameSite: config.sameSite,
    path: '/',
    ...(config.domain ? { domain: config.domain } : {}),
  })
}
