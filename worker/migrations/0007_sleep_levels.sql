-- The night segment by segment (local HH:MM and stage) and how many times you woke up.
ALTER TABLE days ADD COLUMN sleep_levels TEXT;
ALTER TABLE days ADD COLUMN awake_count INTEGER;
