import type { Env } from '../../config/env.ts'
import type { PaymentProvider } from './payment-provider.ts'
import {
  createMockPaymentProvider,
  DEFAULT_MOCK_WEBHOOK_SECRET,
} from './mock-payment.provider.ts'

export function createPaymentProvider(env: Env): PaymentProvider {
  const secret = env.PAYMENT_WEBHOOK_SECRET ?? DEFAULT_MOCK_WEBHOOK_SECRET

  switch (env.PAYMENT_PROVIDER) {
    case 'mock':
      return createMockPaymentProvider({ secret })
  }
}
