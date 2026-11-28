"""Shared feature engineering module to guarantee training/inference parity."""

from __future__ import annotations

import holidays
import numpy as np
import pandas as pd

FEATURES: list[str] = [
    "medicine_code",
    "day_of_week",
    "month",
    "day_of_year",
    "sin_doy",
    "cos_doy",
    "sin_doy2",
    "cos_doy2",
    "season_code",
    "is_weekend",
    "is_holiday",
]

SEASON_MAP: dict[int, str] = {
    12: "Winter",
    1: "Winter",
    2: "Winter",
    3: "Summer",
    4: "Summer",
    5: "Summer",
    6: "Monsoon",
    7: "Monsoon",
    8: "Monsoon",
    9: "Monsoon",
    10: "Autumn",
    11: "Autumn",
}

SEASON_CODES: dict[str, int] = {
    "Winter": 0,
    "Summer": 1,
    "Monsoon": 2,
    "Autumn": 3,
}

_IN_HOLIDAYS = holidays.country_holidays("IN")


def get_season(month: int) -> str:
    """Map calendar month (1-12) to season name."""
    return SEASON_MAP[month]


def add_calendar_features(
    df: pd.DataFrame,
    medicine_to_code: dict[str, int],
) -> pd.DataFrame:
    """Add deterministic calendar, cyclical seasonal, and medicine encoding features."""
    out = df.copy()
    out["date"] = pd.to_datetime(out["date"])
    out["medicine_code"] = out["medicine"].map(medicine_to_code)
    out["day_of_week"] = out["date"].dt.dayofweek
    out["month"] = out["date"].dt.month
    out["day_of_year"] = out["date"].dt.dayofyear
    angle = 2.0 * np.pi * out["day_of_year"] / 365.25
    out["sin_doy"] = np.sin(angle)
    out["cos_doy"] = np.cos(angle)
    out["sin_doy2"] = np.sin(2.0 * angle)
    out["cos_doy2"] = np.cos(2.0 * angle)
    out["season"] = out["month"].map(get_season)
    out["season_code"] = out["season"].map(SEASON_CODES)
    out["is_weekend"] = (out["day_of_week"] >= 5).astype(int)
    out["is_holiday"] = out["date"].dt.date.map(lambda d: int(d in _IN_HOLIDAYS))
    return out
