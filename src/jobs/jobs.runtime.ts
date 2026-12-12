import { Queue, Worker } from 'bullmq'
import { Redis } from 'ioredis'
import type { Env } from '../config/env.ts'
import type { NotificationDeliveryService } from '../modules/notifications/notification-delivery.service.ts'
import type { NotificationDeliveryQueue } from '../modules/notifications/notification-delivery.queue.ts'
import type { QuotationService } from '../modules/quotations/quotation.service.ts'
import type { MetalRateSyncService } from '../modules/pricing/metal-rate-sync.service.ts'

const QUEUE_PREFIX = 'jew'
const NOTIFICATION_DELIVERY_QUEUE = 'notification-delivery'
const SCHEDULED_JOBS_QUEUE = 'scheduled-jobs'

const QUOTATION_EXPIRY_JOB = 'expire-quotations'
const METAL_RATE_SYNC_JOB = 'sync-metal-rates'
const NOTIFICATION_SWEEP_JOB = 'sweep-notification-deliveries'

const DELIVERY_ATTEMPTS = 5
const STARTUP_TIMEOUT_MS = 10_000

interface DeliveryJobData {
  deliveryId: string
}

interface Logger {
  info(message: string, ...args: unknown[]): void
  error(message: string, ...args: unknown[]): void
}

export interface NotificationDeliveryQueueHandle extends NotificationDeliveryQueue {
  waitUntilReady(): Promise<void>
  ping(): Promise<boolean>
  close(): Promise<void>
}

export interface JobRuntime {
  start(): Promise<void>
  stop(): Promise<void>
}

export interface JobRuntimeDeps {
  env: Env
  deliveryQueue: NotificationDeliveryQueueHandle
  notificationDeliveryService: NotificationDeliveryService
  quotationService: Pick<QuotationService, 'expireOverdue'>
  metalRateSyncService: Pick<MetalRateSyncService, 'sync'>
  logger?: Logger
}

function connectionFor(
  env: Env,
  options: { enableOfflineQueue?: boolean } = {},
) {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    ...options,
  })
}

async function closeRedis(client: Redis) {
  if (client.status !== 'end') {
    client.disconnect()
  }
}

async function withTimeout<T>(promise: Promise<T>, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), STARTUP_TIMEOUT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export function createNotificationDeliveryQueue(env: Env): NotificationDeliveryQueueHandle {
  const connection = connectionFor(env, { enableOfflineQueue: false })
  const queue = new Queue<DeliveryJobData>(NOTIFICATION_DELIVERY_QUEUE, {
    connection,
    prefix: QUEUE_PREFIX,
  })

  return {
    async enqueueDelivery(deliveryId) {
      await queue.add(
        'deliver',
        { deliveryId },
        {
          jobId: `delivery-${deliveryId}`,
          attempts: DELIVERY_ATTEMPTS,
          backoff: { type: 'exponential', delay: 5_000 },
          removeOnComplete: { age: 86_400, count: 1_000 },
          removeOnFail: true,
        },
      )
    },

    async waitUntilReady() {
      await queue.waitUntilReady()
    },

    async ping() {
      const client = await queue.getBackend().connection.client
      await client.info()
      return true
    },

    async close() {
      await queue.close()
      await closeRedis(connection)
    },
  }
}

export function createJobRuntime({
  env,
  deliveryQueue,
  notificationDeliveryService,
  quotationService,
  metalRateSyncService,
  logger = console,
}: JobRuntimeDeps): JobRuntime {
  let scheduledQueue: Queue | null = null
  let deliveryWorker: Worker<DeliveryJobData> | null = null
  let scheduledWorker: Worker | null = null
  let connections: Redis[] = []

  return {
    async start() {
      const scheduledConnection = connectionFor(env)
      const deliveryWorkerConnection = connectionFor(env)
      const scheduledWorkerConnection = connectionFor(env)
      connections = [
        scheduledConnection,
        deliveryWorkerConnection,
        scheduledWorkerConnection,
      ]

      scheduledQueue = new Queue(SCHEDULED_JOBS_QUEUE, {
        connection: scheduledConnection,
        prefix: QUEUE_PREFIX,
      })
      deliveryWorker = new Worker<DeliveryJobData>(
        NOTIFICATION_DELIVERY_QUEUE,
        async (job) => {
          await notificationDeliveryService.process(job.data.deliveryId)
        },
        {
          connection: deliveryWorkerConnection,
          prefix: QUEUE_PREFIX,
          concurrency: 5,
        },
      )
      scheduledWorker = new Worker(
        SCHEDULED_JOBS_QUEUE,
        async (job) => {
          switch (job.name) {
            case QUOTATION_EXPIRY_JOB:
              return quotationService.expireOverdue()
            case METAL_RATE_SYNC_JOB:
              return metalRateSyncService.sync()
            case NOTIFICATION_SWEEP_JOB:
              return notificationDeliveryService.sweep(new Date())
            default:
              throw new Error(`Unknown scheduled job: ${job.name}`)
          }
        },
        {
          connection: scheduledWorkerConnection,
          prefix: QUEUE_PREFIX,
          concurrency: 1,
        },
      )

      deliveryWorker.on('failed', (job, error) => {
        logger.error(`Notification delivery job ${job?.id ?? 'unknown'} failed`, error)
      })
      deliveryWorker.on('error', (error) => {
        logger.error('Notification delivery worker error', error)
      })
      scheduledWorker.on('failed', (job, error) => {
        logger.error(`Scheduled job ${job?.name ?? 'unknown'} failed`, error)
      })
      scheduledWorker.on('error', (error) => {
        logger.error('Scheduled worker error', error)
      })

      await withTimeout(
        Promise.all([
          deliveryQueue.waitUntilReady(),
          scheduledQueue.waitUntilReady(),
          deliveryWorker.waitUntilReady(),
          scheduledWorker.waitUntilReady(),
        ]),
        'Redis did not become ready within 10 seconds. Check REDIS_URL and that Redis is running.',
      )

      await scheduledQueue.upsertJobScheduler(
        'quotation-expiry',
        { every: env.QUOTATION_EXPIRY_INTERVAL_MINUTES * 60_000 },
        { name: QUOTATION_EXPIRY_JOB, data: {} },
      )
      await scheduledQueue.upsertJobScheduler(
        'metal-rate-sync',
        { every: env.METAL_RATE_SYNC_INTERVAL_MINUTES * 60_000 },
        { name: METAL_RATE_SYNC_JOB, data: {} },
      )
      await scheduledQueue.upsertJobScheduler(
        'notification-delivery-sweep',
        { every: env.NOTIFICATION_SWEEP_INTERVAL_MINUTES * 60_000 },
        { name: NOTIFICATION_SWEEP_JOB, data: {} },
      )

      logger.info('Background job workers and schedulers started')
    },

    async stop() {
      await Promise.all([
        deliveryWorker?.close(true),
        scheduledWorker?.close(true),
        scheduledQueue?.close(),
      ])
      await Promise.all(connections.map(closeRedis))
      await deliveryQueue.close()
      deliveryWorker = null
      scheduledWorker = null
      scheduledQueue = null
      connections = []
    },
  }
}
