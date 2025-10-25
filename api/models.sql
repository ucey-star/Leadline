CREATE TABLE IF NOT EXISTS utilities (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  state CHAR(2) NOT NULL,
  contact_email TEXT,
  inventory_source_url TEXT,
  arcgis_layer_url TEXT,
  service_area_geom GEOMETRY(MULTIPOLYGON, 4326),
  last_ingested_at TIMESTAMPTZ
);

CREATE TYPE classification AS ENUM (
  'LEAD',
  'GALVANIZED_REQUIRING_REPLACEMENT',
  'UNKNOWN',
  'NON_LEAD'
);

CREATE TABLE IF NOT EXISTS service_lines (
  id BIGSERIAL PRIMARY KEY,
  utility_id INT REFERENCES utilities(id) ON DELETE CASCADE,
  address_raw TEXT,
  address_std TEXT,
  location GEOMETRY(POINT, 4326),
  customer_side_material TEXT,
  utility_side_material TEXT,
  classification classification NOT NULL,
  confidence REAL,
  source_updated_at TIMESTAMPTZ,
  ingested_at TIMESTAMPTZ DEFAULT NOW(),
  source_row_id TEXT,
  meta JSONB
);

CREATE INDEX IF NOT EXISTS service_lines_geom_idx ON service_lines USING GIST (location);

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  locale TEXT DEFAULT 'en'
);

CREATE TABLE IF NOT EXISTS alerts (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
  utility_id INT REFERENCES utilities(id) ON DELETE CASCADE,
  address_std TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_notified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS events (
  id BIGSERIAL PRIMARY KEY,
  source_row_id TEXT,
  utility_id INT REFERENCES utilities(id) ON DELETE CASCADE,
  old_classification classification,
  new_classification classification,
  changed_at TIMESTAMPTZ DEFAULT NOW()
);