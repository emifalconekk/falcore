-- Each street run's route, simplified (readTrack in @panel/core). Apart from activities so its queries stay light; null: the run has no GPS.
CREATE TABLE run_tracks (
  activity_id TEXT PRIMARY KEY,
  track TEXT
);
