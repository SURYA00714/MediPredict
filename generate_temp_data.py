"""Temporary mini dataset generator (replace data/sales.csv with real data later)."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from features import get_season

SEED = 42
START_DATE = "2024-01-01"
END_DATE = "2025-12-31"

# Medicine base demand and seasonal multipliers
MEDICINE_PROFILES: dict[str, dict[str, float | dict[str, float]]] = {
    "Paracetamol": {
        "base": 38.0,
        "season": {"Winter": 1.25, "Summer": 0.90, "Monsoon": 1.35, "Autumn": 1.00},
    },
    "Cough Syrup": {
        "base": 22.0,
        "season": {"Winter": 1.65, "Summer": 0.65, "Monsoon": 1.40, "Autumn": 1.05},
    },
    "Antacid": {
        "base": 28.0,
        "season": {"Winter": 1.00, "Summer": 1.20, "Monsoon": 0.95, "Autumn": 1.10},
    },
    "Antibiotic": {
        "base": 18.0,
        "season": {"Winter": 1.20, "Summer": 0.85, "Monsoon": 1.45, "Autumn": 1.00},
    },
    "Vitamin C": {
        "base": 24.0,
        "season": {"Winter": 1.45, "Summer": 0.95, "Monsoon": 1.25, "Autumn": 1.05},
    },
}


def main() -> None:
    rng = np.random.default_rng(SEED)
    dates = pd.date_range(START_DATE, END_DATE, freq="D")
    rows: list[dict[str, object]] = []

    for dt in dates:
        season = get_season(dt.month)
        weekend_mult = 0.85 if dt.dayofweek >= 5 else 1.04
        for med, cfg in MEDICINE_PROFILES.items():
            base = float(cfg["base"])
            season_mult = float(cfg["season"][season])  # type: ignore[index]
            expected = base * season_mult * weekend_mult
            qty = max(0, int(round(rng.normal(expected, expected * 0.14))))
            rows.append(
                {
                    "date": dt.strftime("%Y-%m-%d"),
                    "medicine": med,
                    "quantity_sold": qty,
                }
            )

    out_path = Path(__file__).parent / "data" / "sales.csv"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_csv(out_path, index=False)
    print(f"Generated temporary mini dataset: {out_path} ({len(rows)} rows)")


if __name__ == "__main__":
    main()
