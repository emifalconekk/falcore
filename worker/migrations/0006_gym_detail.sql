-- Routine, duration and records of each gym session, read from openGym.
ALTER TABLE gym_sessions ADD COLUMN routine_id TEXT;
ALTER TABLE gym_sessions ADD COLUMN duration_s INTEGER;
ALTER TABLE gym_sessions ADD COLUMN prs TEXT NOT NULL DEFAULT '[]';
