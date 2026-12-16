-- A run's watch laps and heart rate every 5 seconds, for the rep table and the heart rate blocks.
ALTER TABLE activities ADD COLUMN laps TEXT;
ALTER TABLE activities ADD COLUMN hr_samples TEXT;
