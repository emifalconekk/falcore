-- On a treadmill the watch measures the speed wrong; this is the work speed the athlete said in km/h.
ALTER TABLE activities ADD COLUMN treadmill_kmh REAL;
