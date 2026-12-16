-- What went to the watch last: Garmin's workout id, to replace it, and the version sent, to know if it still matches.
ALTER TABLE plan_sessions ADD COLUMN watch_workout_id INTEGER;
ALTER TABLE plan_sessions ADD COLUMN watch_sent TEXT;
