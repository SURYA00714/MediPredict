"""Preprocessing, time-based model training, evaluation, and model.pkl export."""

from __future__ import annotations

import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sklearn.model_selection import TimeSeriesSplit
from statsmodels.tsa.arima.model import ARIMA

from features import FEATURES, add_calendar_features

BASE_DIR = Path(__file__).parent
RAW_DATA_PATH = BASE_DIR / "data" / "sales.csv"
CLEAN_DATA_PATH = BASE_DIR / "data" / "clean_data.csv"
MODEL_PATH = BASE_DIR / "model.pkl"
RANDOM_STATE = 42


def load_and_clean_data(raw_path: Path = RAW_DATA_PATH) -> tuple[pd.DataFrame, dict[str, int]]:
    """Load raw CSV, clean invalid/duplicate rows, and engineer features."""
    if not raw_path.exists():
        raise FileNotFoundError(f"Raw dataset not found at {raw_path}")

    df = pd.read_csv(raw_path)
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    df["quantity_sold"] = pd.to_numeric(df["quantity_sold"], errors="coerce")
    df = df.dropna(subset=["date", "medicine", "quantity_sold"])
    df = df[df["quantity_sold"] >= 0].copy()
    df["medicine"] = df["medicine"].astype(str).str.strip()
    # Sum multiple transactions on the same day for the same medicine
    df = df.groupby(["medicine", "date"], as_index=False)["quantity_sold"].sum()
    df = df.sort_values(["medicine", "date"]).reset_index(drop=True)

    # Exclude newly added medicines with < 30 days of history from ML training
    counts = df["medicine"].value_counts()
    eligible_meds = counts[counts >= 30].index.tolist()
    if eligible_meds:
        df = df[df["medicine"].isin(eligible_meds)].copy()

    # Cap extreme single-day bulk spikes per medicine (99th percentile)
    df["quantity_sold"] = df.groupby("medicine")["quantity_sold"].transform(
        lambda s: s.clip(upper=max(s.quantile(0.99), s.median() * 3.0))
    )

    medicines = sorted(df["medicine"].unique().tolist())
    medicine_to_code = {med: idx for idx, med in enumerate(medicines)}
    clean_df = add_calendar_features(df, medicine_to_code)

    CLEAN_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    clean_df.to_csv(CLEAN_DATA_PATH, index=False)
    return clean_df, medicine_to_code


def _evaluate(y_true: np.ndarray, y_pred: np.ndarray) -> tuple[float, float]:
    """Compute MAE and RMSE."""
    y_pred_clipped = np.clip(y_pred, 0, None)
    mae = float(mean_absolute_error(y_true, y_pred_clipped))
    rmse = float(root_mean_squared_error(y_true, y_pred_clipped))
    return round(mae, 3), round(rmse, 3)


def _naive_baseline_predict(train: pd.DataFrame, test: pd.DataFrame) -> np.ndarray:
    """Predict same day last week (t - 7 days)."""
    history = pd.concat([train, test], ignore_index=True)
    lookup = history.set_index(["medicine", "date"])["quantity_sold"].to_dict()
    med_means = train.groupby("medicine")["quantity_sold"].mean().to_dict()

    preds: list[float] = []
    for row in test.itertuples(index=False):
        prev_date = row.date - pd.Timedelta(days=7)
        val = lookup.get((row.medicine, prev_date), med_means.get(row.medicine, 0.0))
        preds.append(float(val))
    return np.array(preds, dtype=float)


def _tune_random_forest(X_train: pd.DataFrame, y_train: pd.Series) -> RandomForestRegressor:
    """Tune Random Forest using TimeSeriesSplit on the training set."""
    tscv = TimeSeriesSplit(n_splits=3)
    best_score = float("inf")
    best_params: dict[str, int] = {"n_estimators": 200, "max_depth": 10}

    for n_est in (100, 200, 300):
        for depth in (6, 10, 16):
            scores: list[float] = []
            for tr_idx, val_idx in tscv.split(X_train):
                model = RandomForestRegressor(
                    n_estimators=n_est,
                    max_depth=depth,
                    min_samples_leaf=2,
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                )
                model.fit(X_train.iloc[tr_idx], y_train.iloc[tr_idx])
                preds = model.predict(X_train.iloc[val_idx])
                scores.append(float(root_mean_squared_error(y_train.iloc[val_idx], preds)))
            mean_rmse = float(np.mean(scores))
            if mean_rmse < best_score:
                best_score = mean_rmse
                best_params = {"n_estimators": n_est, "max_depth": depth}

    final_rf = RandomForestRegressor(
        n_estimators=best_params["n_estimators"],
        max_depth=best_params["max_depth"],
        min_samples_leaf=2,
        random_state=RANDOM_STATE,
        n_jobs=-1,
    )
    final_rf.fit(X_train, y_train)
    return final_rf


def _arima_predict(train: pd.DataFrame, test: pd.DataFrame) -> np.ndarray:
    """Fit ARIMA(1, 1, 1) per medicine on training series and forecast test horizon."""
    preds = np.zeros(len(test), dtype=float)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for med in test["medicine"].unique():
            tr_series = (
                train[train["medicine"] == med]
                .sort_values("date")["quantity_sold"]
                .astype(float)
                .values
            )
            te_mask = (test["medicine"] == med).values
            n_steps = int(te_mask.sum())
            try:
                fitted = ARIMA(tr_series, order=(1, 1, 1)).fit()
                fc = fitted.forecast(steps=n_steps)
                preds[te_mask] = np.clip(fc, 0, None)
            except Exception:
                preds[te_mask] = float(np.mean(tr_series))
    return preds


def train_and_evaluate(raw_path: Path = RAW_DATA_PATH, model_path: Path = MODEL_PATH) -> dict[str, object]:
    """Run full time-split training, comparison, and export models."""
    df, medicine_to_code = load_and_clean_data(raw_path)
    df = df.sort_values("date").reset_index(drop=True)

    # Use time-based split on the dense series (last ~17% = ~4 months of daily data)
    cut_date = df["date"].max() - pd.DateOffset(months=4)
    if (df["date"] > cut_date).sum() < 60:
        cut_date = df["date"].iloc[int(len(df) * 0.83)]
    train = df[df["date"] <= cut_date].copy()
    test = df[df["date"] > cut_date].copy()

    X_train, y_train = train[FEATURES], train["quantity_sold"]
    X_test, y_test = test[FEATURES], test["quantity_sold"]

    results: list[dict[str, object]] = []
    tabular_models: dict[str, dict[str, object]] = {}

    # 1. Naive Baseline
    naive_preds = _naive_baseline_predict(train, test)
    naive_mae, naive_rmse = _evaluate(y_test.values, naive_preds)
    results.append({"Model": "Naive Baseline (Last Week)", "MAE": naive_mae, "RMSE": naive_rmse})

    # 2. Linear Regression
    lr = LinearRegression()
    lr.fit(X_train, y_train)
    lr_preds = np.clip(lr.predict(X_test), 0, None)
    lr_mae, lr_rmse = _evaluate(y_test.values, lr_preds)
    results.append({"Model": "Linear Regression", "MAE": lr_mae, "RMSE": lr_rmse})
    tabular_models["Linear Regression"] = {"model": lr, "preds": lr_preds, "rmse": lr_rmse}

    # 3. Random Forest (Tuned)
    rf = _tune_random_forest(X_train, y_train)
    rf_preds = np.clip(rf.predict(X_test), 0, None)
    rf_mae, rf_rmse = _evaluate(y_test.values, rf_preds)
    results.append({"Model": "Random Forest (Tuned)", "MAE": rf_mae, "RMSE": rf_rmse})
    tabular_models["Random Forest (Tuned)"] = {"model": rf, "preds": rf_preds, "rmse": rf_rmse}

    # 4. Gradient Boosting
    gbr = GradientBoostingRegressor(
        n_estimators=220,
        max_depth=4,
        learning_rate=0.06,
        random_state=RANDOM_STATE,
    )
    gbr.fit(X_train, y_train)
    gbr_preds = np.clip(gbr.predict(X_test), 0, None)
    gbr_mae, gbr_rmse = _evaluate(y_test.values, gbr_preds)
    results.append({"Model": "Gradient Boosting", "MAE": gbr_mae, "RMSE": gbr_rmse})
    tabular_models["Gradient Boosting"] = {"model": gbr, "preds": gbr_preds, "rmse": gbr_rmse}

    # 5. HistGradientBoosting (Native Categorical Medicine + Fourier)
    hgbr = HistGradientBoostingRegressor(
        max_iter=250,
        max_depth=5,
        learning_rate=0.05,
        categorical_features=[0],
        random_state=RANDOM_STATE,
    )
    hgbr.fit(X_train, y_train)
    hgbr_preds = np.clip(hgbr.predict(X_test), 0, None)
    hgbr_mae, hgbr_rmse = _evaluate(y_test.values, hgbr_preds)
    results.append({"Model": "HistGradientBoosting", "MAE": hgbr_mae, "RMSE": hgbr_rmse})
    tabular_models["HistGradientBoosting"] = {"model": hgbr, "preds": hgbr_preds, "rmse": hgbr_rmse}

    # 5. ARIMA (Time-Series Comparison)
    arima_preds = _arima_predict(train, test)
    arima_mae, arima_rmse = _evaluate(y_test.values, arima_preds)
    results.append({"Model": "ARIMA (1,1,1)", "MAE": arima_mae, "RMSE": arima_rmse})

    metrics_df = pd.DataFrame(results).sort_values("RMSE").reset_index(drop=True)

    best_name = min(tabular_models, key=lambda k: float(tabular_models[k]["rmse"]))
    best_entry = tabular_models[best_name]

    test_eval = test[["date", "medicine", "quantity_sold"]].copy()
    test_eval["predicted"] = np.round(best_entry["preds"], 2)  # type: ignore[arg-type]

    # Store per-model test evaluations so Admin can switch models cleanly
    available_models = {
        name: {
            "model": entry["model"],
            "rmse": float(entry["rmse"]),
            "test_preds": np.round(entry["preds"], 2).tolist(),  # type: ignore[arg-type]
        }
        for name, entry in tabular_models.items()
    }

    artifact = {
        "model": best_entry["model"],
        "model_name": best_name,
        "available_models": available_models,
        "features": FEATURES,
        "medicine_to_code": medicine_to_code,
        "medicines": sorted(medicine_to_code.keys()),
        "rmse": float(best_entry["rmse"]),
        "naive_rmse": naive_rmse,
        "metrics_df": metrics_df,
        "test_eval": test_eval,
        "data_source": "Temporary Mini Dataset (replace data/sales.csv with real data later)",
    }
    joblib.dump(artifact, model_path)
    return artifact


if __name__ == "__main__":
    bundle = train_and_evaluate()
    print("=== Model Comparison (Time-Based Split: Last 4 Months) ===")
    print(bundle["metrics_df"].to_string(index=False))
    print(f"\nSaved best model ({bundle['model_name']}, RMSE={bundle['rmse']}) to {MODEL_PATH}")
