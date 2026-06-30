-- Multi-LLM channel analysis cache
-- channel_id holds the cache key "<channelId>:<lang>" (fits VARCHAR(50), same trick as ai_insights)

CREATE TABLE IF NOT EXISTS channel_analyses (
  channel_id VARCHAR(50) PRIMARY KEY,
  language VARCHAR(10) DEFAULT 'en',
  filter_score NUMERIC(3,2),
  filter_trusted BOOLEAN,
  filter_flags JSONB,
  filter_reason TEXT,
  gpt_summary JSONB,
  claude_analysis JSONB,
  gemini_classification JSONB,
  overall_score INT,
  recommendation VARCHAR(50),
  executive_summary TEXT,
  key_insights JSONB,
  recommendations JSONB,
  report JSONB NOT NULL,
  processing_time_ms INT,
  generated_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_channel_analyses_expires ON channel_analyses(expires_at);
