import asyncio, os
import psycopg
import httpx
from mapping import classify

# --- CONFIG ---
# 1) Set the Feature Layer URL for EBMUD's inventory layer (without /query)
# Example: export EBMUD_LAYER="https://gis.ebmud.com/server/rest/services/Hosted/Lead_Service_Line_Inventory/FeatureServer/0"
FEATURE_LAYER_URL = os.getenv("EBMUD_LAYER")
UTILITY_ID = int(os.getenv("UTILITY_ID", 1))  # ensure this matches your 'utilities' row
DB_URL = os.getenv("DATABASE_URL", "postgresql://leadline:leadline@localhost:5432/leadline")
PAGE_SIZE = int(os.getenv("PAGE_SIZE", 2000))

assert FEATURE_LAYER_URL, "Set EBMUD_LAYER env var to the FeatureServer layer URL (no /query)"

def map_slclass_to_enum(s: str | None) -> str:
    s = (s or "").strip().lower()
    if s == "lead":
        return "LEAD"
    if s.startswith("galvanized"):
        return "GALVANIZED_REQUIRING_REPLACEMENT"
    if s == "non-lead" or s == "nonlead" or s == "non lead":
        return "NON_LEAD"
    return "UNKNOWN"

async def fetch_features(client: httpx.AsyncClient, offset=0, page_size=PAGE_SIZE):
    params = {
        "where": "1=1",
        "outFields": "*",
        "resultOffset": offset,
        "resultRecordCount": page_size,
        "f": "json",
        "outSR": 4326,
    }
    r = await client.get(f"{FEATURE_LAYER_URL}/query", params=params, timeout=120)
    r.raise_for_status()
    return r.json()

async def upsert_rows(rows):
    async with await psycopg.AsyncConnection.connect(DB_URL) as conn:
        async with conn.cursor() as cur:
            for f in rows:
                a = (f.get("attributes") or {})
                # ✅ Philly fields
                addr = (
                    a.get("FullAddr") or a.get("FULLADDR") or
                    a.get("STREET_ADDRESS") or a.get("Address") or a.get("service_address") or ""
                )
                city = a.get("City") or a.get("CITY") or ""
                address_std = ", ".join(x for x in [addr, city] if x)

                # Classification: prefer SLClass if present
                slclass = a.get("SLClass")
                if slclass:
                    cls = map_slclass_to_enum(slclass)
                else:
                    # fall back to your generic classifier if you want
                    cust = a.get("Customer_Side_Material") or a.get("material_customer") or a.get("CustomerSide")
                    util = a.get("District_Side_Material") or a.get("material_utility") or a.get("UtilitySide")
                    notes = a.get("Notes") or a.get("COMMENTS") or ""
                    hist_lead = ("lead was installed" in notes.lower()) or ("historical" in notes.lower())
                    cls = classify(cust, util, hist_lead)

                source_row_id = str(a.get("OBJECTID") or a.get("ObjectID") or a.get("FID") or "")

                geom = f.get("geometry") or {}
                x, y = geom.get("x"), geom.get("y")
                if x is not None and y is not None:
                    loc_expr = "ST_SetSRID(ST_MakePoint(%s,%s), 4326)"
                    loc_params = [x, y]
                else:
                    loc_expr = "NULL"
                    loc_params = []

                sql = f"""
                    INSERT INTO service_lines(
                        utility_id, address_raw, address_std,
                        customer_side_material, utility_side_material,
                        classification, source_row_id, meta, location
                    )
                    VALUES (
                        %s, %s, %s,
                        NULL, NULL,
                        %s::classification, %s,
                        jsonb_build_object('slclass', %s::text),
                        {loc_expr}
                    )
                    ON CONFLICT (utility_id, source_row_id)
                    DO UPDATE SET
                        address_raw = EXCLUDED.address_raw,
                        address_std = EXCLUDED.address_std,
                        classification = EXCLUDED.classification,
                        -- only overwrite location if new row has a point
                        location = COALESCE(EXCLUDED.location, service_lines.location),
                        meta = EXCLUDED.meta,
                        ingested_at = NOW();
                """
                params = [UTILITY_ID, addr, address_std, cls, source_row_id, slclass, *loc_params]
                await cur.execute(sql, params)
        await conn.commit()
        
async def main():
    async with httpx.AsyncClient() as client:
        offset = 0
        total = 0
        while True:
            data = await fetch_features(client, offset)
            feats = data.get("features", [])
            if not feats:
                break
            await upsert_rows(feats)
            total += len(feats)
            if not data.get("exceededTransferLimit"):
                break
            offset += len(feats)
        print(f"Ingested {total} rows for UTILITY_ID={UTILITY_ID}")

if __name__ == "__main__":
    asyncio.run(main())