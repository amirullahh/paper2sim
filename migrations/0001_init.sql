CREATE TABLE simulations (
  slug TEXT PRIMARY KEY,
  source_key TEXT NOT NULL,
  source_url TEXT,
  title TEXT NOT NULL,
  spec_json TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'passed', 'failed')),
  heal_attempts INTEGER NOT NULL DEFAULT 0,
  token_hash TEXT NOT NULL,
  report_json TEXT,
  trace_json TEXT NOT NULL,
  featured INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_simulations_source ON simulations(source_key, status);

CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  prompt TEXT NOT NULL,
  perturbation_json TEXT NOT NULL,
  metrics_json TEXT,
  verdict_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE usage (
  bucket TEXT NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (bucket, day)
);
