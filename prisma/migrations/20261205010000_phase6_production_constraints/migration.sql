-- Production task weights are copied from immutable order snapshots and must stay positive.
ALTER TABLE "production_tasks"
  ADD CONSTRAINT "production_tasks_estimated_weight_positive_check"
  CHECK ("estimated_weight_grams" IS NULL OR "estimated_weight_grams" > 0);

-- Attachment metadata always describes a non-empty file.
ALTER TABLE "production_attachments"
  ADD CONSTRAINT "production_attachments_size_bytes_positive_check"
  CHECK ("size_bytes" > 0);
