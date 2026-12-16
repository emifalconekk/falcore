-- The calorie phase is gone (#47): drop it from the stored profile.
UPDATE settings SET value = json_remove(value, '$.caloriePhase') WHERE key = 'profile';
