-- Sleep goals (#46): one per kind, the target stored as JSON ("08:00" or 7.5).
CREATE TABLE IF NOT EXISTS sleep_goals (
  kind TEXT PRIMARY KEY CHECK (kind IN ('bedtime', 'wake', 'hours', 'score', 'regularity')),
  target TEXT NOT NULL
);

-- The 08:00 wake goal moves from the race goals to sleep.
INSERT INTO sleep_goals (kind, target) SELECT 'wake', json_quote(wake_time) FROM goals WHERE kind = 'wake' AND wake_time IS NOT NULL ORDER BY id DESC LIMIT 1 ON CONFLICT (kind) DO NOTHING;
DELETE FROM goals WHERE kind = 'wake';
