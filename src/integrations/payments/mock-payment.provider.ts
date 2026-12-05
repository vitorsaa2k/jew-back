import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { UnauthorizedError, ValidationError } from '../../shared/errors/app-error.ts'
import type { PaymentProvider, CreateProviderPaymentInput } from './payment-provider.ts'
import type {
  CreatedProviderPayment,
  VerifiedPaymentWebhook,
} from '../../modules/payments/payment.types.ts'

export const DEFAULT_MOCK_WEBHOOK_SECRET = 'dev-mock-webhook-secret-change-me'

const webhookSchema = z
  .object({
    id: z.string().trim().min(1).max(200),
    type: z.enum([
      'PAYMENT_SUCCEEDED',
      'PAYMENT_FAILED',
      'PAYMENT_REFUNDED',
      'PAYMENT_PARTIALLY_REFUNDED',
    ]),
    data: z
      .object({
        paymentId: z.string().trim().min(1).max(200),
        amount: z
          .string()
          .regex(/^\d{1,18}(?:\.\d{1,4})?$/, 'Invalid webhook amount')
          .optional(),
        currency: z
          .string()
          .regex(/^[A-Z]{3}$/, 'Invalid webhook currency')
          .optional(),
      })
      .strict(),
  })
  .strict()

function signatureFor(rawBody: string, secret: string): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex')
}

export function createMockPaymentProvider({
  secret,
}: {
  secret: string
}): PaymentProvider {
  return {
    name: 'mock',

    async createPayment(input: CreateProviderPaymentInput): Promise<CreatedProviderPayment> {
      const providerPaymentId = `mock_${randomUUID()}`

      if (input.method === 'PIX') {
        return {
          providerPaymentId,
          instructions: {
            type: 'PIX',
            code: `000201MOCK${providerPaymentId.replaceAll('-', '').toUpperCase()}`,
            expiresInSeconds: 1800,
          },
          metadata: { mock: true },
        }
      }

      if (input.method === 'CREDIT_CARD') {
        return {
          providerPaymentId,
          instructions: {
            type: 'CREDIT_CARD',
            redirectUrl: `http://localhost:5173/mock-payment/${providerPaymentId}`,
            expiresInSeconds: 1800,
          },
          metadata: { mock: true },
        }
      }

      return {
        providerPaymentId,
        instructions: {
          type: 'PAYMENT_ON_PICKUP',
          message: 'Payment is due at pickup',
        },
        metadata: { mock: true },
      }
    },

    verifyWebhook({
      rawBody,
      headers,
    }: {
      rawBody: string
      headers: Record<string, string | undefined>
    }): VerifiedPaymentWebhook {
      const normalized = Object.fromEntries(
        Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
      )
      const received = normalized['x-mock-signature']

      if (!received) {
        throw new UnauthorizedError('Missing webhook signature')
      }

      const expected = signatureFor(rawBody, secret)
      const receivedBuffer = Buffer.from(received, 'utf8')
      const expectedBuffer = Buffer.from(expected, 'utf8')

      if (
        receivedBuffer.length !== expectedBuffer.length ||
        !timingSafeEqual(receivedBuffer, expectedBuffer)
      ) {
        throw new UnauthorizedError('Invalid webhook signature')
      }

      let parsedJson: unknown

      try {
        parsedJson = JSON.parse(rawBody)
      } catch {
        throw new ValidationError('Webhook body must be valid JSON')
      }

      const parsed = webhookSchema.safeParse(parsedJson)

      if (!parsed.success) {
        throw new ValidationError(
          'Invalid webhook payload',
          parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          })),
        )
      }

      return {
        providerEventId: parsed.data.id,
        type: parsed.data.type,
        providerPaymentId: parsed.data.data.paymentId,
        amount: parsed.data.data.amount ?? null,
        currency: parsed.data.data.currency ?? null,
        payload: parsed.data,
      }
    },
  }
}
