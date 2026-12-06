-- CreateEnum
CREATE TYPE "ProductionTaskStatus" AS ENUM ('WAITING', 'ASSIGNED', 'IN_PROGRESS', 'QUALITY_CHECK', 'COMPLETED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "ProductionPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "ProductionActivityType" AS ENUM ('TASK_CREATED', 'ASSIGNED', 'REASSIGNED', 'STATUS_CHANGED', 'NOTE_ADDED', 'PROBLEM_REPORTED', 'ATTACHMENT_ADDED', 'PRIORITY_CHANGED', 'DUE_DATE_CHANGED', 'INSTRUCTIONS_UPDATED');

-- AlterEnum
ALTER TYPE "OrderEventSource" ADD VALUE 'PRODUCTION';

-- CreateTable
CREATE TABLE "production_tasks" (
    "id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "status" "ProductionTaskStatus" NOT NULL DEFAULT 'WAITING',
    "priority" "ProductionPriority" NOT NULL DEFAULT 'NORMAL',
    "assigned_to_user_id" UUID,
    "assigned_at" TIMESTAMP(3),
    "due_date" TIMESTAMP(3),
    "production_instructions" TEXT,
    "estimated_weight_grams" DECIMAL(10,4),
    "material_code" TEXT,
    "material_name" TEXT,
    "purity_code" TEXT,
    "purity_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "production_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_activities" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "type" "ProductionActivityType" NOT NULL,
    "from_status" "ProductionTaskStatus",
    "to_status" "ProductionTaskStatus",
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_attachments" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "production_tasks_order_item_id_key" ON "production_tasks"("order_item_id");

-- CreateIndex
CREATE INDEX "production_tasks_status_due_date_idx" ON "production_tasks"("status", "due_date");

-- CreateIndex
CREATE INDEX "production_tasks_assigned_to_user_id_status_idx" ON "production_tasks"("assigned_to_user_id", "status");

-- CreateIndex
CREATE INDEX "production_tasks_priority_idx" ON "production_tasks"("priority");

-- CreateIndex
CREATE INDEX "production_tasks_created_at_idx" ON "production_tasks"("created_at");

-- CreateIndex
CREATE INDEX "production_activities_task_id_created_at_idx" ON "production_activities"("task_id", "created_at");

-- CreateIndex
CREATE INDEX "production_activities_actor_user_id_idx" ON "production_activities"("actor_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "production_attachments_storage_key_key" ON "production_attachments"("storage_key");

-- CreateIndex
CREATE INDEX "production_attachments_task_id_created_at_idx" ON "production_attachments"("task_id", "created_at");

-- AddForeignKey
ALTER TABLE "production_tasks" ADD CONSTRAINT "production_tasks_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_tasks" ADD CONSTRAINT "production_tasks_assigned_to_user_id_fkey" FOREIGN KEY ("assigned_to_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_activities" ADD CONSTRAINT "production_activities_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "production_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_activities" ADD CONSTRAINT "production_activities_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_attachments" ADD CONSTRAINT "production_attachments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "production_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
