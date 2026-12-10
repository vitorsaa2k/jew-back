export interface WhatsAppMessage {
  to: string
  body: string
}

export interface SentWhatsAppMessage {
  providerMessageId: string
}

export interface WhatsAppProvider {
  readonly name: string
  readonly isConfigured: boolean
  send(message: WhatsAppMessage): Promise<SentWhatsAppMessage>
}
