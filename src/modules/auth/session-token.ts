import { createHmac, randomBytes } from 'node:crypto'

const TOKEN_BYTES = 32

export function generateSessionToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url')
}

export function hashSessionToken(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('hex')
}
