# LeadLine MVP (Bay Area – EBMUD first)

## 0) Prereqs
- Docker, Python 3.11+, Node 18+

## 1) Run DB
cd infra && docker compose up -d

## 2) Initialize schema
psql postgresql://leadline:leadline@localhost:5432/leadline -f ../api/models.sql

## 3) Insert EBMUD into `utilities`
psql postgresql://leadline:leadline@localhost:5432/leadline -c "INSERT INTO utilities(name,state,inventory_source_url,arcgis_layer_url) VALUES ('East Bay Municipal Utility District (EBMUD)','CA','https://www.ebmud.com/water/water-quality/lead/lead-service-line-inventory/','${EBMUD_LAYER}') RETURNING id;"
# Save the returned id as UTILITY_ID

## 4) Ingest from ArcGIS
export EBMUD_LAYER="https://<copy-from-network-tab>/FeatureServer/0"
export UTILITY_ID=1
export DATABASE_URL=postgresql://leadline:leadline@localhost:5432/leadline
python etl/arcgis_pull.py

## 5) Start API
cd api && uvicorn main:app --host 0.0.0.0 --port 8000 --reload

## 6) Start Web
cd web && npm i && npm run dev

Open http://localhost:3000 and search an East Bay address you know is on the map.