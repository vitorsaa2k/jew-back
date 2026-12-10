import type { Env } from '../../config/env.ts'
import { createDisabledWhatsAppProvider } from './disabled-whatsapp.provider.ts'
import type { WhatsAppProvider } from './whatsapp-provider.ts'

export function createWhatsAppProvider(env: Env): WhatsAppProvider {
  switch (env.WHATSAPP_PROVIDER) {
    case 'disabled':
      return createDisabledWhatsAppProvider()
  }
}
