-- Which notices already went out: one per kind and day.
CREATE TABLE notices_sent (
  kind TEXT NOT NULL,
  date TEXT NOT NULL,
  PRIMARY KEY (kind, date)
);
