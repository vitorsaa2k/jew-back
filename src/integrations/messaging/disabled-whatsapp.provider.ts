import type { WhatsAppProvider } from './whatsapp-provider.ts'

export function createDisabledWhatsAppProvider(): WhatsAppProvider {
  return {
    name: 'disabled',
    isConfigured: false,

    async send(): Promise<never> {
      throw new Error('WhatsApp provider is not configured')
    },
  }
}
