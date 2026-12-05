ALTER TABLE "orders"
  ADD CONSTRAINT "orders_subtotal_nonnegative" CHECK ("subtotal" >= 0),
  ADD CONSTRAINT "orders_total_nonnegative" CHECK ("total" >= 0);

ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "order_items_unit_price_nonnegative" CHECK ("unit_price" >= 0),
  ADD CONSTRAINT "order_items_total_price_nonnegative" CHECK ("total_price" >= 0);

ALTER TABLE "pricing_snapshots"
  ADD CONSTRAINT "pricing_snapshots_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "pricing_snapshots_material_cost_nonnegative" CHECK ("material_cost" >= 0),
  ADD CONSTRAINT "pricing_snapshots_labor_cost_nonnegative" CHECK ("labor_cost" >= 0),
  ADD CONSTRAINT "pricing_snapshots_additional_costs_nonnegative" CHECK ("additional_costs" >= 0),
  ADD CONSTRAINT "pricing_snapshots_discount_nonnegative" CHECK ("discount" >= 0),
  ADD CONSTRAINT "pricing_snapshots_unit_price_nonnegative" CHECK ("unit_price" >= 0),
  ADD CONSTRAINT "pricing_snapshots_total_price_nonnegative" CHECK ("total_price" >= 0),
  ADD CONSTRAINT "pricing_snapshots_final_price_nonnegative" CHECK ("final_price" >= 0);

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount_positive" CHECK ("amount" > 0);
