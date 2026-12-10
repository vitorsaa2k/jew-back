import type { Env } from '../../config/env.ts'
import { createDisabledEmailProvider } from './disabled-email.provider.ts'
import type { EmailProvider } from './email-provider.ts'
import { createMockEmailProvider } from './mock-email.provider.ts'

export function createEmailProvider(env: Env): EmailProvider {
  switch (env.EMAIL_PROVIDER) {
    case 'mock':
      return createMockEmailProvider({ from: env.EMAIL_FROM })
    case 'disabled':
      return createDisabledEmailProvider()
  }
}
