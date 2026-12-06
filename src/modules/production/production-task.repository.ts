import type {
  AddProductionAttachmentData,
  AssignProductionTaskData,
  CreateProductionActivityData,
  CreateProductionTaskData,
  ProductionActivityListParams,
  ProductionActivityListResult,
  ProductionActivityRecord,
  ProductionAttachmentRecord,
  ProductionTaskListParams,
  ProductionTaskListResult,
  ProductionTaskProgress,
  ProductionTaskRecord,
  TransitionProductionTaskData,
  UpdateProductionTaskDetailsData,
} from './production-task.types.ts'

export interface ProductionTaskRepository {
  findById(id: string): Promise<ProductionTaskRecord | null>
  findMany(params: ProductionTaskListParams): Promise<ProductionTaskListResult>
  createMissingForOrder(orderId: string, tasks: CreateProductionTaskData[]): Promise<number>
  assign(id: string, data: AssignProductionTaskData): Promise<ProductionTaskRecord>
  updateDetails(
    id: string,
    data: UpdateProductionTaskDetailsData,
  ): Promise<ProductionTaskRecord>
  transition(
    id: string,
    data: TransitionProductionTaskData,
  ): Promise<ProductionTaskRecord>
  getProgressForOrder(orderId: string): Promise<ProductionTaskProgress>
  addActivity(data: CreateProductionActivityData & { taskId: string }): Promise<ProductionActivityRecord>
  findActivities(
    taskId: string,
    params: ProductionActivityListParams,
  ): Promise<ProductionActivityListResult>
  addAttachment(data: AddProductionAttachmentData): Promise<ProductionAttachmentRecord>
  findAttachment(
    taskId: string,
    attachmentId: string,
  ): Promise<ProductionAttachmentRecord | null>
  countAttachments(taskId: string): Promise<number>
}
