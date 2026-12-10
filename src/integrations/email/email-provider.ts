export interface EmailMessage {
  to: string
  subject: string
  text: string
}

export interface SentEmail {
  providerMessageId: string
}

export interface EmailProvider {
  readonly name: string
  readonly isConfigured: boolean
  send(message: EmailMessage): Promise<SentEmail>
}
