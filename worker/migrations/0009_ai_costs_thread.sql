-- Which chat each AI call belongs to, for the spend detail; null for calls outside a chat and for older rows.
ALTER TABLE ai_costs ADD COLUMN thread_id TEXT;
