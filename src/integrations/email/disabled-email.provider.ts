import type { EmailProvider } from './email-provider.ts'

export function createDisabledEmailProvider(): EmailProvider {
  return {
    name: 'disabled',
    isConfigured: false,

    async send(): Promise<never> {
      throw new Error('Email provider is not configured')
    },
  }
}
