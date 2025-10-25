# Normalize ArcGIS fields → our enum (works with EBMUD + many Esri LSL deployments)

LEAD = "LEAD"
GRR = "GALVANIZED_REQUIRING_REPLACEMENT"
UNK = "UNKNOWN"
NON = "NON_LEAD"

KEYWORDS_UNKNOWN = ("unknown", "unverified", "tbd")

def _norm(s):
    return (s or "").strip().lower()

def classify(material_customer: str | None, material_utility: str | None, hist_lead: bool | None):
    mc, mu = _norm(material_customer), _norm(material_utility)

    # Any explicit lead mention on either side
    if "lead" in mc or "lead" in mu:
        return LEAD

    # Galvanized + known/past lead context
    if "galvanized" in mc and (hist_lead is True):
        return GRR

    # Unknown on either side
    if any(k in mc for k in KEYWORDS_UNKNOWN) or any(k in mu for k in KEYWORDS_UNKNOWN):
        return UNK

    return NON

# Normalize ArcGIS fields → our enum

def classify(material_customer: str | None, material_utility: str | None, hist_lead: bool | None):
    mc = (material_customer or "").lower()
    mu = (material_utility or "").lower()
    if "lead" in mc or "lead" in mu:
        return "LEAD"
    if "galvanized" in mc and (hist_lead is True):
        return "GALVANIZED_REQUIRING_REPLACEMENT"
    if any(x in mc for x in ["unknown", "unverified"]) or any(x in mu for x in ["unknown", "unverified"]):
        return "UNKNOWN"
    return "NON_LEAD"