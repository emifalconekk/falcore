-- Weight and reps of each done set, per exercise, read from openGym.
ALTER TABLE gym_sessions ADD COLUMN entries TEXT NOT NULL DEFAULT '[]';
