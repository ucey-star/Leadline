import re
from fastapi import FastAPI, Query, HTTPException
from pydantic import BaseModel
from typing import Optional, List
import os
import db
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="LeadLine API")
# ---- utility-specific link map ----
# curated per-utility links (unchanged except EBMUD is /lead)

EPA_PROTECT = "https://www.epa.gov/ground-water-and-drinking-water/protect-your-tap-quick-check-lead"
GENERIC_LEAD_INFO = "https://www.epa.gov/ground-water-and-drinking-water/lead-service-lines"

UTILITY_LINKS = {
    1: {  # EBMUD
        "inventory": "https://www.ebmud.com/lead",
        "protect_your_tap": EPA_PROTECT,
    },
    2: {  # Philadelphia Water Dept
        "inventory": "https://water.phila.gov/service-line/",
        "protect_your_tap": EPA_PROTECT,
    },
}

DEFAULT_LINKS = {
    "inventory": GENERIC_LEAD_INFO,
    "protect_your_tap": EPA_PROTECT,
}


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class LookupResponse(BaseModel):
    utility: dict
    classification: str
    confidence: Optional[float] = None
    links: dict
    next_steps: List[str]
    locale: str = "en"
    lat: Optional[float] = None     # 👈 add
    lng: Optional[float] = None 


class SuggestItem(BaseModel):
    address: str
    lat: Optional[float] = None
    lng: Optional[float] = None

class SuggestResponse(BaseModel):
    items: List[SuggestItem]

# Extremely small demo lookup: substring match within one utility
async def find_any_record(address: str):
    return await db.fetchrow(
        """
        SELECT
          sl.classification, sl.address_std,
          ST_Y(sl.location) AS lat, ST_X(sl.location) AS lng,
          u.id, u.name, u.state, u.inventory_source_url
        FROM service_lines sl
        JOIN utilities u ON u.id = sl.utility_id
        WHERE sl.address_std ILIKE %s
        ORDER BY similarity(sl.address_std, %s) DESC NULLS LAST
        LIMIT 1
        """,
        f"%{address}%", address
    )

def _tokens(s: str):
    # split to alphanum tokens, drop very short ones so “st”, “ca” still pass
    return [t for t in re.findall(r"[A-Za-z0-9]+", s) if len(t) >= 1]

async def smart_lookup(address: str, utility_id: int | None = None):
    toks = _tokens(address)
    if not toks:
        return None

    where_tokens = " AND ".join(["sl.address_std ILIKE %s"] * len(toks))
    like_params = [f"%{t}%" for t in toks]

    util_filter = "TRUE" if utility_id is None else "sl.utility_id = %s"
    util_params = [] if utility_id is None else [utility_id]

    sql = f"""
    SELECT
      sl.classification,
      sl.address_std,
      ST_Y(sl.location) AS lat, ST_X(sl.location) AS lng,
      u.id, u.name, u.state, u.inventory_source_url,
      COALESCE(similarity(sl.address_std, %s), 0) AS score
    FROM service_lines sl
    JOIN utilities u ON u.id = sl.utility_id
    WHERE {util_filter}
      AND {where_tokens}
    ORDER BY score DESC, sl.address_std
    LIMIT 1
    """
    params = [address, *util_params, *like_params]
    return await db.fetchrow(sql, *params)

def build_links(util_id: int, inv_url: str | None):
    curated = UTILITY_LINKS.get(util_id, {})
    return {
        "inventory": curated.get("inventory") or inv_url or GENERIC_LEAD_INFO,
        "request_test": curated.get("request_test") or GENERIC_LEAD_INFO,
        "protect_your_tap": EPA_PROTECT,
    }

def build_steps(classification: str, util_id: int, locale: str):
    # default (generic)
    en = [
        "Check your service line (magnet/scratch test) and take a photo.",
        "Request a water test from your local utility or county health department.",
        "Use cold water for cooking/drinking; consider NSF/ANSI 53 or 58 filters.",
    ]
    es = [
        "Revise su tubería de servicio (prueba con imán/raspado) y tome una foto.",
        "Solicite una prueba de agua a su compañía de agua o al departamento de salud del condado.",
        "Use agua fría para cocinar/beber; considere filtros NSF/ANSI 53 o 58.",
    ]

    # EBMUD tweaks
    if util_id == 1:
        en[1] = "Request a water test from EBMUD or Alameda/Contra Costa County."
        es[1] = "Solicite una prueba de agua a EBMUD o al condado (Alameda/Contra Costa)."

    # Philadelphia tweaks
    if util_id == 2:
        en[1] = "Request a water test from Philadelphia Water Department."
        es[1] = "Solicite una prueba de agua al Philadelphia Water Department."

    return es if locale == "es" else en

@app.get("/v1/lookup", response_model=LookupResponse)
async def lookup(address: str = Query(..., min_length=3), locale: str = Query("en"), utility_id: Optional[int] = Query(None)):
    row = await smart_lookup(address, utility_id=utility_id)
    if not row:
        raise HTTPException(status_code=404, detail="No close match yet—try a simpler address (number + street + city).")
    classification, address_std, lat, lng, util_id, util_name, state, inv_url, _score = row

    links = build_links(util_id, inv_url)
    steps = build_steps(classification, util_id, locale)

    return LookupResponse(
        utility={"id": util_id, "name": util_name, "state": state},
        classification=classification,
        links=links,
        next_steps=steps,
        locale=locale,
        lat=lat, lng=lng,
    )

class AlertIn(BaseModel):
    email: str
    address: str
    utility_id: int

@app.post("/v1/alerts")
async def create_alert(payload: AlertIn):
    await db.fetchall(
        "INSERT INTO users(email) VALUES(%s) ON CONFLICT (email) DO NOTHING RETURNING id",
        payload.email,
    )
    user = await db.fetchrow("SELECT id FROM users WHERE email=%s", payload.email)
    await db.fetchall(
        "INSERT INTO alerts(user_id, utility_id, address_std) VALUES(%s,%s,%s)",
        user[0], payload.utility_id, payload.address
    )
    return {"ok": True}


@app.get("/v1/suggest", response_model=SuggestResponse)
async def suggest(prefix: str = Query(..., min_length=2),
                  limit: int = Query(8, ge=1, le=20),
                  utility_id: Optional[int] = Query(None)):
    util_filter = "TRUE" if utility_id is None else "utility_id = %s"
    util_param = [] if utility_id is None else [utility_id]

    rows = await db.fetchall(
        f"""
        SELECT address_std,
               ST_Y(location) AS lat,
               ST_X(location) AS lng
        FROM service_lines
        WHERE {util_filter}
          AND location IS NOT NULL
          AND lower(address_std) LIKE lower(%s)
        ORDER BY COALESCE(similarity(address_std, %s), 0) DESC, address_std
        LIMIT %s
        """,
        *util_param, f"%{prefix}%", prefix, limit
    )
    items = [{"address": r[0], "lat": r[1], "lng": r[2]} for r in rows]
    return SuggestResponse(items=items)