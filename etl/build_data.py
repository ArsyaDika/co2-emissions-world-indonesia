"""Bangun data dasbor: metrik per negara, uji mundur dan prakiraan per metode.
Sumber: OWID CO2 data (github.com/owid/co2-data). Dibatasi 1990-2024."""
import json, sys, warnings
from pathlib import Path
import numpy as np, pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing
warnings.filterwarnings("ignore")

SRC = Path(sys.argv[1]); OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
df = pd.read_csv(SRC)
YEARS = list(range(1990, 2025))
METRICS = ["co2","co2_per_capita","co2_per_gdp","coal_co2","oil_co2","gas_co2","cement_co2","flaring_co2",
           "total_ghg","total_ghg_excluding_lucf","methane","nitrous_oxide","land_use_change_co2","co2_including_luc","population","gdp","cumulative_co2","primary_energy_consumption"]

ent = df[(df.iso_code.notna() & (df.iso_code.str.len()==3)) | (df.country=="World")]
ent = ent[ent.year.between(1990, 2024)]

def series(g, col):
    s = g.set_index("year")[col].reindex(YEARS)
    return [None if pd.isna(v) else round(float(v), 3) for v in s]

def fc(y, h, kind):
    y = np.asarray(y, float)
    if kind == "naive": return np.repeat(y[-1], h)
    if kind == "linear10": return np.polyval(np.polyfit(np.arange(10), y[-10:], 1), np.arange(10, 10+h))
    if kind == "holt": return ExponentialSmoothing(y, trend="add", damped_trend=True).fit().forecast(h)

ORIGINS = [2006, 2009, 2012, 2015, 2018]   # rolling forecast origins
SEL_ORIGINS = [2006, 2009, 2012]            # used only to choose a method (tests end 2018)
HELD = 2018                                 # held-out origin: never used to choose a method
H = 6
KINDS = ["naive", "linear10", "holt", "ensemble"]

def base_fc(y, h, kind):
    y = np.asarray(y, float)
    if kind == "naive": return np.repeat(y[-1], h)
    if kind == "linear10": return np.polyval(np.polyfit(np.arange(10), y[-10:], 1), np.arange(10, 10+h))
    if kind == "holt": return ExponentialSmoothing(y, trend="add", damped_trend=True).fit().forecast(h)

def fc(y, h, kind):
    if kind == "ensemble": return np.mean([base_fc(y, h, k) for k in KINDS[:3]], axis=0)
    return base_fc(y, h, kind)

def ape_of(f, actual):
    a = np.asarray(actual, float)
    return np.abs(np.asarray(f)[:len(a)] - a) / np.maximum(np.abs(a), 1e-9) * 100

countries = {}; forecasts = {}; raw_ape = {}   # raw_ape[name][kind][origin] = list of APE by horizon
for name, g in ent.groupby("country"):
    iso = g.iso_code.dropna().iloc[0] if g.iso_code.notna().any() else "WLD"
    countries[name] = {"iso": iso, **{m: series(g, m) for m in METRICS}}
    s = g.set_index("year")["co2"].reindex(YEARS)
    if s.isna().sum() > 5 or pd.isna(s.iloc[-1]): continue
    s = s.interpolate().bfill(); v = s.values
    res = {}; ape = {}
    for k in KINDS:
        try:
            ape[k] = {}
            for o in ORIGINS:
                n_tr = o - 1990 + 1; act = v[n_tr:n_tr+H]
                ape[k][o] = [round(float(x), 2) for x in ape_of(fc(v[:n_tr], H, k), act)]
            sel = float(np.mean([np.mean(ape[k][o]) for o in SEL_ORIGINS]))
            res[k] = {"sel": round(sel, 1), "held": ape[k][HELD],
                      "backtest": [round(float(x), 2) for x in fc(v[:HELD-1990+1], H, k)],
                      "forecast": [round(float(x), 2) for x in fc(v, H, k)]}
        except Exception:
            ape.pop(k, None); res.pop(k, None)
    if len(res) == len(KINDS):
        forecasts[name] = {"best": min(res, key=lambda k: res[k]["sel"]), "methods": res}; raw_ape[name] = ape

# ---- pooled validation (entities with CO2 >= 1 Mt in 2024; tiny emitters give unstable percentage errors)
big = [n for n in forecasts if (countries[n]["co2"][-1] or 0) >= 1]
def pool(kind, origins, h):
    return [raw_ape[n][kind][o][h] for n in big for o in origins if len(raw_ape[n][kind][o]) > h]
validation = {"entities": len(big), "origins": ORIGINS, "selection_origins": SEL_ORIGINS, "held_out_origin": HELD, "methods": {}, "bands": {}, "coverage": {}}
for k in KINDS:
    validation["methods"][k] = {"median_held_apeh": [round(float(np.median(pool(k, [HELD], h))), 1) for h in range(H)],
        "median_held": round(float(np.median([np.mean(forecasts[n]["methods"][k]["held"]) for n in big])), 1)}
    validation["bands"][k] = [round(float(np.quantile(pool(k, ORIGINS, h), 0.8)), 1) for h in range(H)]
    cal = [round(float(np.quantile(pool(k, [o for o in ORIGINS if o <= 2012], h), 0.8)), 3) for h in range(H)]
    validation["coverage"][k] = [round(float(np.mean([e <= cal[h] for e in pool(k, [HELD], h)])), 2) for h in range(H)]
validation["selected_median_held"] = round(float(np.median([np.mean(forecasts[n]["methods"][forecasts[n]["best"]]["held"]) for n in big])), 1)
validation["selected_counts"] = {k: sum(forecasts[n]["best"] == k for n in big) for k in KINDS}

meta = {"source": "Our World in Data CO2 and GHG emissions (github.com/owid/co2-data), release 2026-11-10",
        "years": [1990, 2024], "gdp_last_year": 2022, "forecast_years": list(range(2025, 2031)), "validation": validation,
        "notes": ["GDP ends in 2022", "Consumption-based emissions not included", "Aggregates (continents) excluded; World kept"]}
json.dump(meta, open(OUT/"meta.json","w"), indent=1)
json.dump(countries, open(OUT/"countries.json","w"), separators=(",",":"))
json.dump(forecasts, open(OUT/"forecasts.json","w"), separators=(",",":"))
print("countries", len(countries), "forecasts", len(forecasts)); print(json.dumps(validation, indent=1))
