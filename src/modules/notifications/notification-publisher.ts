import type { NotificationEvent, NotificationPublisher } from './notification.types.ts'

interface Logger {
  error(message: string, error?: unknown): void
}

export function createSafeNotificationPublisher(
  delegate: NotificationPublisher,
  logger: Logger = console,
): NotificationPublisher {
  return {
    async publish(event: NotificationEvent) {
      try {
        await delegate.publish(event)
      } catch (error) {
        logger.error(`Failed to publish notification event ${event.type}`, error)
      }
    },
  }
}
