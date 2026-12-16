-- Chats can be pinned to the top of the list (#43).
ALTER TABLE threads ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
