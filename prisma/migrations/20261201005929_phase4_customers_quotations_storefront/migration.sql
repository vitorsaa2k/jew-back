-- CreateEnum
CREATE TYPE "CustomRequestStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'QUOTED', 'ACCEPTED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED');

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "street" TEXT,
    "number" TEXT,
    "complement" TEXT,
    "neighborhood" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postal_code" TEXT,
    "country" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_order_requests" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "jewelry_type" TEXT NOT NULL,
    "material_id" UUID,
    "purity_id" UUID,
    "approximate_weight_grams" DECIMAL(10,4),
    "size" TEXT,
    "description" TEXT NOT NULL,
    "customization_requirements" TEXT,
    "status" "CustomRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custom_order_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_request_attachments" (
    "id" UUID NOT NULL,
    "custom_request_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_request_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotations" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "custom_request_id" UUID,
    "status" "QuotationStatus" NOT NULL DEFAULT 'DRAFT',
    "jewelry_type" TEXT,
    "description" TEXT,
    "customization_requirements" TEXT,
    "material_id" UUID,
    "purity_id" UUID,
    "weight_grams" DECIMAL(10,4),
    "currency" VARCHAR(3) NOT NULL,
    "material_cost" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "labor_cost" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "additional_costs" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "discount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "manual_adjustment" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "final_price" DECIMAL(18,4) NOT NULL,
    "estimated_delivery_days" INTEGER,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "sent_at" TIMESTAMP(3),
    "accepted_at" TIMESTAMP(3),
    "rejected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_user_id_key" ON "customers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE INDEX "customers_name_idx" ON "customers"("name");

-- CreateIndex
CREATE INDEX "customers_phone_idx" ON "customers"("phone");

-- CreateIndex
CREATE INDEX "custom_order_requests_customer_id_status_idx" ON "custom_order_requests"("customer_id", "status");

-- CreateIndex
CREATE INDEX "custom_order_requests_status_idx" ON "custom_order_requests"("status");

-- CreateIndex
CREATE INDEX "custom_order_requests_material_id_idx" ON "custom_order_requests"("material_id");

-- CreateIndex
CREATE INDEX "custom_order_requests_purity_id_idx" ON "custom_order_requests"("purity_id");

-- CreateIndex
CREATE INDEX "custom_order_requests_created_at_idx" ON "custom_order_requests"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "custom_request_attachments_storage_key_key" ON "custom_request_attachments"("storage_key");

-- CreateIndex
CREATE INDEX "custom_request_attachments_custom_request_id_idx" ON "custom_request_attachments"("custom_request_id");

-- CreateIndex
CREATE INDEX "quotations_customer_id_status_idx" ON "quotations"("customer_id", "status");

-- CreateIndex
CREATE INDEX "quotations_status_expires_at_idx" ON "quotations"("status", "expires_at");

-- CreateIndex
CREATE INDEX "quotations_custom_request_id_idx" ON "quotations"("custom_request_id");

-- CreateIndex
CREATE INDEX "quotations_created_at_idx" ON "quotations"("created_at");

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_order_requests" ADD CONSTRAINT "custom_order_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_order_requests" ADD CONSTRAINT "custom_order_requests_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_order_requests" ADD CONSTRAINT "custom_order_requests_purity_id_fkey" FOREIGN KEY ("purity_id") REFERENCES "material_purities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_request_attachments" ADD CONSTRAINT "custom_request_attachments_custom_request_id_fkey" FOREIGN KEY ("custom_request_id") REFERENCES "custom_order_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_custom_request_id_fkey" FOREIGN KEY ("custom_request_id") REFERENCES "custom_order_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_purity_id_fkey" FOREIGN KEY ("purity_id") REFERENCES "material_purities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain constraints
ALTER TABLE "customers" ADD CONSTRAINT "customers_email_lowercase_check" CHECK ("email" = lower("email"));
ALTER TABLE "custom_order_requests" ADD CONSTRAINT "custom_order_requests_weight_check" CHECK ("approximate_weight_grams" IS NULL OR "approximate_weight_grams" > 0);
ALTER TABLE "custom_request_attachments" ADD CONSTRAINT "custom_request_attachments_size_check" CHECK ("size_bytes" > 0);
ALTER TABLE "custom_request_attachments" ADD CONSTRAINT "custom_request_attachments_mime_check" CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp'));
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_weight_check" CHECK ("weight_grams" IS NULL OR "weight_grams" > 0);
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_values_check" CHECK (
    "material_cost" >= 0
    AND "labor_cost" >= 0
    AND "additional_costs" >= 0
    AND "discount" >= 0
    AND "manual_adjustment" >= 0
    AND "final_price" > 0
    AND ("estimated_delivery_days" IS NULL OR "estimated_delivery_days" >= 0)
);
