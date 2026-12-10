export interface NotificationDeliveryQueue {
  enqueueDelivery(deliveryId: string): Promise<void>
}

export const noopNotificationDeliveryQueue: NotificationDeliveryQueue = {
  async enqueueDelivery() {},
}
