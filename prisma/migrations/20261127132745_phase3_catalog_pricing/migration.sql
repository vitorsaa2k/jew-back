-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('FIXED_PRICE', 'MATERIAL_BASED', 'CUSTOM_ORDER');

-- CreateTable
CREATE TABLE "materials" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_purities" (
    "id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "factor" DECIMAL(6,4) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "material_purities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "metal_rates" (
    "id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "price_per_gram" DECIMAL(18,4) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "source" TEXT NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_manual" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "metal_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category_id" UUID,
    "product_type" "ProductType" NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "estimated_production_days" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_images" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "alt_text" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "material_id" UUID,
    "purity_id" UUID,
    "available_sizes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "estimated_weight_grams" DECIMAL(10,4),
    "fixed_price" DECIMAL(18,4),
    "pricing_rule_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_rules" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "material_loss_allowance" DECIMAL(6,4) NOT NULL DEFAULT 0,
    "labor_cost" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "additional_costs" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "margin_percentage" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "manual_adjustment" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "product_id" UUID,
    "category_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pricing_rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "materials_code_key" ON "materials"("code");

-- CreateIndex
CREATE INDEX "materials_is_active_idx" ON "materials"("is_active");

-- CreateIndex
CREATE INDEX "material_purities_material_id_idx" ON "material_purities"("material_id");

-- CreateIndex
CREATE INDEX "material_purities_is_active_idx" ON "material_purities"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "material_purities_material_id_code_key" ON "material_purities"("material_id", "code");

-- CreateIndex
CREATE INDEX "metal_rates_material_id_currency_recorded_at_idx" ON "metal_rates"("material_id", "currency", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "metal_rates_currency_recorded_at_idx" ON "metal_rates"("currency", "recorded_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "product_categories_name_key" ON "product_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "product_categories_slug_key" ON "product_categories"("slug");

-- CreateIndex
CREATE INDEX "product_categories_is_active_idx" ON "product_categories"("is_active");

-- CreateIndex
CREATE INDEX "products_is_published_is_archived_idx" ON "products"("is_published", "is_archived");

-- CreateIndex
CREATE INDEX "products_category_id_idx" ON "products"("category_id");

-- CreateIndex
CREATE INDEX "products_product_type_idx" ON "products"("product_type");

-- CreateIndex
CREATE INDEX "product_images_product_id_sort_order_idx" ON "product_images"("product_id", "sort_order");

-- CreateIndex
CREATE INDEX "product_variants_product_id_idx" ON "product_variants"("product_id");

-- CreateIndex
CREATE INDEX "product_variants_material_id_idx" ON "product_variants"("material_id");

-- CreateIndex
CREATE INDEX "product_variants_purity_id_idx" ON "product_variants"("purity_id");

-- CreateIndex
CREATE INDEX "product_variants_pricing_rule_id_idx" ON "product_variants"("pricing_rule_id");

-- CreateIndex
CREATE INDEX "product_variants_is_active_idx" ON "product_variants"("is_active");

-- CreateIndex
CREATE INDEX "pricing_rules_is_active_idx" ON "pricing_rules"("is_active");

-- CreateIndex
CREATE INDEX "pricing_rules_product_id_idx" ON "pricing_rules"("product_id");

-- CreateIndex
CREATE INDEX "pricing_rules_category_id_idx" ON "pricing_rules"("category_id");

-- AddForeignKey
ALTER TABLE "material_purities" ADD CONSTRAINT "material_purities_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "metal_rates" ADD CONSTRAINT "metal_rates_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_purity_id_fkey" FOREIGN KEY ("purity_id") REFERENCES "material_purities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_pricing_rule_id_fkey" FOREIGN KEY ("pricing_rule_id") REFERENCES "pricing_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain constraints
ALTER TABLE "material_purities" ADD CONSTRAINT "material_purities_factor_check" CHECK ("factor" > 0 AND "factor" <= 1);
ALTER TABLE "metal_rates" ADD CONSTRAINT "metal_rates_price_per_gram_check" CHECK ("price_per_gram" > 0);
ALTER TABLE "metal_rates" ADD CONSTRAINT "metal_rates_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_weight_check" CHECK ("estimated_weight_grams" IS NULL OR "estimated_weight_grams" > 0);
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_fixed_price_check" CHECK ("fixed_price" IS NULL OR "fixed_price" >= 0);
ALTER TABLE "products" ADD CONSTRAINT "products_estimated_days_check" CHECK ("estimated_production_days" IS NULL OR "estimated_production_days" >= 0);
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_values_check" CHECK ("material_loss_allowance" >= 0 AND "material_loss_allowance" <= 1 AND "labor_cost" >= 0 AND "additional_costs" >= 0 AND "margin_percentage" >= 0 AND "margin_percentage" <= 10);
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_scope_check" CHECK (NOT ("product_id" IS NOT NULL AND "category_id" IS NOT NULL));

-- One active rule per scope
CREATE UNIQUE INDEX "pricing_rules_active_global_key" ON "pricing_rules" ((true)) WHERE "is_active" AND "product_id" IS NULL AND "category_id" IS NULL;
CREATE UNIQUE INDEX "pricing_rules_active_product_key" ON "pricing_rules" ("product_id") WHERE "is_active" AND "product_id" IS NOT NULL;
CREATE UNIQUE INDEX "pricing_rules_active_category_key" ON "pricing_rules" ("category_id") WHERE "is_active" AND "category_id" IS NOT NULL;

-- Seed precious metals and purity factors
INSERT INTO "materials" ("id", "code", "name", "is_active", "created_at", "updated_at") VALUES
    ('a0000000-0000-4000-8000-000000000001', 'GOLD', 'Gold', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('a0000000-0000-4000-8000-000000000002', 'SILVER', 'Silver', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "material_purities" ("id", "material_id", "code", "name", "factor", "is_active", "created_at", "updated_at") VALUES
    ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '24K', '24 Karat Gold', 1.0000, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', '18K', '18 Karat Gold', 0.7500, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', '14K', '14 Karat Gold', 0.5833, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('b0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002', '999', 'Fine Silver 999', 0.9990, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('b0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000002', '925', 'Sterling Silver 925', 0.9250, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
