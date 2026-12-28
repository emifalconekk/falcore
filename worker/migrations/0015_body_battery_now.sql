-- The level at the last sync; the high and low only say how far the day went.
ALTER TABLE days ADD COLUMN body_battery_now INTEGER;
