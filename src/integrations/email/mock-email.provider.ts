import { randomUUID } from 'node:crypto'
import type { EmailMessage, EmailProvider, SentEmail } from './email-provider.ts'

export function createMockEmailProvider({
  from,
  logger = console,
}: {
  from: string
  logger?: Pick<Console, 'info'>
}): EmailProvider {
  return {
    name: 'mock',
    isConfigured: true,

    async send(message: EmailMessage): Promise<SentEmail> {
      const providerMessageId = `mock_email_${randomUUID()}`

      logger.info(`[email:mock] from=${from} to=${message.to} subject=${message.subject}`)

      return { providerMessageId }
    },
  }
}
