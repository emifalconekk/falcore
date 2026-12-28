-- Runs added from the chat, outside the plan: they do not count towards it, and go away if they are not run.
ALTER TABLE plan_sessions ADD COLUMN extra INTEGER NOT NULL DEFAULT 0;
