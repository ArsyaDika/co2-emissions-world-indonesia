"""Emissions by sector from Climate Watch (historical emissions, data source 'Climate Watch', all GHG and CO2).
Usage: python etl/build_sectors.py <historical_emissions.csv> <site/data dir>. Output: sectors.json keyed by OWID country name."""
import json, sys
from pathlib import Path
import pandas as pd

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
d = pd.read_csv(SRC)
yrs = [str(y) for y in range(1990, 2024)]
iso2name = {v["iso"]: k for k, v in json.load(open(OUT / "countries.json")).items()}
iso2name["WORLD"] = "World"
SECT = ["Electricity/Heat", "Manufacturing/Construction", "Transportation", "Building", "Other Fuel Combustion", "Fugitive Emissions",
        "Industrial Processes", "Agriculture", "Waste", "Bunker Fuels", "Total excluding LULUCF"]  # land-use series left out: FAO allows republication only on request
out = {}
for iso, g in d[d.Sector.isin(SECT)].groupby("ISO"):
    name = iso2name.get(iso)
    if not name: continue
    e = {}
    for s, gs in g.groupby("Sector"):
        row = {}
        for gas, key in (("All GHG", "ghg"), ("CO2", "co2")):
            r = gs[gs.Gas == gas]
            if len(r): row[key] = [None if pd.isna(v) else round(float(v), 2) for v in r.iloc[0][yrs]]
        if row: e[s] = row
    out[name] = e
meta = {"source": "Climate Watch historical emissions (source 'Climate Watch'), downloaded 2026-12-28", "years": [1990, 2023], "unit": "MtCO2e (All GHG), MtCO2 (CO2)"}
json.dump({"meta": meta, "data": out}, open(OUT / "sectors.json", "w"), separators=(",", ":"))
print(len(out), "entities")
