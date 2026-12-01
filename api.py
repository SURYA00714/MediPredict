"""FastAPI REST layer for MediPredict React frontend.

Wraps existing database.py, features.py, and train_model.py without duplicating logic.
Enforces server-side RBAC, Pydantic validation, and safe file upload checks.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import io
import json
import math
import os
import time
from datetime import date
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import database as db
from features import add_calendar_features
from train_model import CLEAN_DATA_PATH, MODEL_PATH, RAW_DATA_PATH, train_and_evaluate

APP_SECRET = os.environ.get("MEDIPREDICT_SECRET", "dev_only_medipredict_hmac_key_change_in_prod")
TOKEN_TTL_SECONDS = 60 * 60 * 8  # 8 hours
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB

app = FastAPI(title="MediPredict API", version="2.0.0")

_extra_origins = [o.strip().rstrip("/") for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", *_extra_origins],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    db.init_db()


# ── Helpers: Token & Model Loading ───────────────────────────────────────────
def _sign_token(payload: dict[str, Any]) -> str:
    body = base64.urlsafe_b64encode(json.dumps(payload).encode("utf-8")).decode("utf-8")
    sig = hmac.new(APP_SECRET.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def _verify_token(token: str) -> dict[str, Any]:
    try:
        body, sig = token.split(".", 1)
        expected = hmac.new(APP_SECRET.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            raise ValueError("Invalid signature")
        payload = json.loads(base64.urlsafe_b64decode(body.encode("utf-8")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")
        return payload
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token.",
        ) from exc


def get_current_user(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    return _verify_token(authorization.removeprefix("Bearer ").strip())


def require_roles(*allowed_roles: str):
    def _guard(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        if user.get("role") not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.get('role')}' is not authorized for this operation.",
            )
        return user

    return _guard


_BUNDLE_CACHE: dict[str, Any] = {"mtime": None, "data": None}
_CLEAN_CACHE: dict[str, Any] = {"mtime": None, "data": None}


def _get_bundle() -> dict[str, Any]:
    if not MODEL_PATH.exists():
        raise HTTPException(status_code=503, detail="Model artifact missing. Run train_model.py.")
    mtime = MODEL_PATH.stat().st_mtime
    if _BUNDLE_CACHE["mtime"] != mtime or _BUNDLE_CACHE["data"] is None:
        _BUNDLE_CACHE["data"] = joblib.load(MODEL_PATH)
        _BUNDLE_CACHE["mtime"] = mtime
    return _BUNDLE_CACHE["data"]


def _get_clean_df() -> pd.DataFrame | None:
    if not CLEAN_DATA_PATH.exists():
        _CLEAN_CACHE["mtime"] = None
        _CLEAN_CACHE["data"] = None
        return None
    mtime = CLEAN_DATA_PATH.stat().st_mtime
    if _CLEAN_CACHE["mtime"] != mtime or _CLEAN_CACHE["data"] is None:
        _CLEAN_CACHE["data"] = pd.read_csv(CLEAN_DATA_PATH, parse_dates=["date"])
        _CLEAN_CACHE["mtime"] = mtime
    return _CLEAN_CACHE["data"]


def _avg_demand_map(cdf: pd.DataFrame | None) -> dict[str, float]:
    if cdf is None or cdf.empty:
        return {}
    cutoff = cdf["date"].max() - pd.Timedelta(days=30)
    return cdf[cdf["date"] >= cutoff].groupby("medicine")["quantity_sold"].mean().to_dict()


# ── Request Schemas ──────────────────────────────────────────────────────────
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class BatchCreateRequest(BaseModel):
    medicine: str = Field(..., min_length=1, max_length=120)
    batch_no: str = Field(..., min_length=1, max_length=64)
    quantity: int = Field(..., ge=1, le=1_000_000)
    expiry_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    category: str = Field(default="General", max_length=80)
    unit_price: float = Field(default=35.0, gt=0)
    cost_price: float = Field(default=20.0, ge=0)
    lead_time_days: int = Field(default=3, ge=1, le=60)
    supplier: str = Field(default="Standard Pharma Dist.", max_length=120)


class BatchRemoveQtyRequest(BaseModel):
    quantity: int = Field(..., ge=1, le=1_000_000)
    reason: str = Field(default="Manual Removal", min_length=1, max_length=120)


class DispenseRequest(BaseModel):
    sale_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    medicine: str = Field(..., min_length=1, max_length=120)
    quantity: int = Field(..., ge=1, le=100_000)


class ForecastRequest(BaseModel):
    medicine: str = Field(..., min_length=1, max_length=120)
    start_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    horizon_days: int = Field(..., ge=1, le=30)
    lead_time_days: int = Field(..., ge=0, le=45)
    current_stock: int = Field(..., ge=0, le=1_000_000)
    shelf_life_cap: int = Field(default=0, ge=0, le=365)


class CreateUserRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")
    full_name: str = Field(..., min_length=2, max_length=100)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(..., pattern=r"^(admin|pharmacist|inventory_manager)$")
    email: str = Field(..., min_length=5, max_length=120)


class NoteCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=500)
    tag: str = Field(default="General", max_length=40)


class SelectModelRequest(BaseModel):
    model_name: str = Field(..., min_length=1, max_length=80)


class InvoiceCreateRequest(BaseModel):
    invoice_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    customer_ref: str = Field(default="Walk-in Customer", max_length=120)
    medicine: str = Field(..., min_length=1, max_length=120)
    quantity: int = Field(..., ge=1, le=100_000)
    unit_price: float = Field(..., gt=0)
    tax_pct: float = Field(default=5.0, ge=0, le=50)
    status: str = Field(default="Paid", pattern=r"^(Paid|Pending)$")


class InvoiceStatusRequest(BaseModel):
    status: str = Field(..., pattern=r"^(Paid|Pending)$")


# ── Endpoints ────────────────────────────────────────────────────────────────
@app.get("/api/health")
def health() -> dict[str, Any]:
    bundle = _get_bundle()
    return {
        "status": "ok",
        "model_name": bundle["model_name"],
        "rmse": float(bundle["rmse"]),
        "medicines": bundle["medicines"],
    }


@app.post("/api/auth/login")
def login(req: LoginRequest) -> dict[str, Any]:
    user = db.authenticate_user(req.username, req.password)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password.")
    payload = {
        "sub": user["id"],
        "username": user["username"],
        "full_name": user["full_name"],
        "role": user["role"],
        "email": user["email"],
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    return {"token": _sign_token(payload), "user": user}


@app.get("/api/auth/me")
def me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return {"user": user}


@app.get("/api/users")
def list_users_endpoint(_: dict[str, Any] = Depends(require_roles("admin"))) -> dict[str, Any]:
    return {"users": db.list_users()}


@app.post("/api/users")
def create_user_endpoint(
    req: CreateUserRequest,
    _: dict[str, Any] = Depends(require_roles("admin")),
) -> dict[str, Any]:
    ok, msg = db.create_user(req.username, req.full_name, req.password, req.role, req.email)
    if not ok:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)
    return {"message": msg}


@app.delete("/api/users/{user_id}")
def delete_user_endpoint(
    user_id: int,
    current_user: dict[str, Any] = Depends(require_roles("admin")),
) -> dict[str, Any]:
    if int(current_user.get("sub", -1)) == user_id:
        raise HTTPException(status_code=400, detail="Cannot delete your own active admin account.")
    ok, msg = db.delete_user(user_id)
    if not ok:
        raise HTTPException(status_code=404, detail=msg)
    return {"message": msg}


@app.get("/api/notes")
def get_notes(_: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return {"notes": db.list_notes()}


@app.post("/api/notes")
def create_note(req: NoteCreateRequest, user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    note_id = db.add_note(str(user.get("full_name", "Staff")), req.content, req.tag)
    return {"id": note_id, "message": "Note saved."}


@app.delete("/api/notes/{note_id}")
def remove_note(note_id: int, _: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if not db.delete_note(note_id):
        raise HTTPException(status_code=404, detail="Note not found.")
    return {"message": "Note deleted."}


@app.get("/api/inventory")
def get_inventory(
    _: dict[str, Any] = Depends(require_roles("admin", "inventory_manager", "pharmacist")),
) -> dict[str, Any]:
    cdf = _get_clean_df()
    batches = db.get_batches_df()
    inv = db.get_inventory_risk_summary(_avg_demand_map(cdf), batches_df=batches)

    velocity: list[dict[str, Any]] = []
    if cdf is not None and not cdf.empty:
        recent = cdf[cdf["date"] >= cdf["date"].max() - pd.Timedelta(days=60)].copy()
        recent["date"] = recent["date"].dt.strftime("%Y-%m-%d")
        velocity = recent[["date", "medicine", "quantity_sold"]].to_dict(orient="records")

    return {
        "kpis": {
            "active_medicines": int(len(inv)),
            "healthy_stock": int((inv["Stock-Out Risk"] == "Low").sum()),
            "reorder_alerts": int(inv["Status"].eq("REORDER").sum()),
            "inventory_value": round(float(inv["Stock Value (₹)"].sum()), 2),
            "value_at_risk": round(float(inv["Value at Risk (₹)"].sum()), 2),
            "usable_units": int(inv["Usable Stock"].sum()),
            "expired_units": int(inv["Expired"].sum()),
            "critical_batches": int(batches["status"].isin(["Critical", "Expired"]).sum()) if not batches.empty else 0,
        },
        "items": inv.to_dict(orient="records"),
        "velocity": velocity,
    }


@app.get("/api/batches")
def get_batches(
    _: dict[str, Any] = Depends(require_roles("admin", "inventory_manager", "pharmacist")),
) -> dict[str, Any]:
    batches = db.get_batches_df()
    meds = db.get_medicines_df()
    return {
        "batches": batches.to_dict(orient="records"),
        "medicines": meds.to_dict(orient="records"),
    }


@app.post("/api/batches")
def create_batch(
    req: BatchCreateRequest,
    _: dict[str, Any] = Depends(require_roles("admin", "inventory_manager")),
) -> dict[str, Any]:
    sku = f"SKU-{req.medicine[:3].upper()}-{abs(hash(req.medicine)) % 1000:03d}"
    db.add_or_update_medicine(
        sku=sku,
        name=req.medicine,
        category=req.category,
        unit_price=req.unit_price,
        cost_price=req.cost_price,
        reorder_level=20,
        lead_time_days=req.lead_time_days,
        supplier=req.supplier,
    )
    db.add_batch(
        medicine_name=req.medicine,
        batch_no=req.batch_no,
        quantity=req.quantity,
        expiry_date=req.expiry_date,
    )
    _ANALYTICS_CACHE["data"] = None
    return {"message": f"Registered {req.quantity} units of {req.medicine} (Batch {req.batch_no})."}


@app.post("/api/batches/{batch_id}/remove")
def remove_batch_qty(
    batch_id: int,
    req: BatchRemoveQtyRequest,
    _: dict[str, Any] = Depends(require_roles("admin", "inventory_manager")),
) -> dict[str, Any]:
    ok, msg = db.remove_batch_quantity(batch_id, req.quantity, req.reason)
    if not ok:
        raise HTTPException(status_code=400, detail=msg)
    return {"message": msg}


@app.delete("/api/medicines/{medicine_id}")
def delete_medicine_product(
    medicine_id: int,
    _: dict[str, Any] = Depends(require_roles("admin", "inventory_manager")),
) -> dict[str, Any]:
    ok, msg = db.remove_medicine_product(medicine_id)
    if not ok:
        raise HTTPException(status_code=404, detail=msg)
    _ANALYTICS_CACHE["data"] = None
    return {"message": msg}


@app.get("/api/sales")
def get_sales(
    _: dict[str, Any] = Depends(require_roles("admin", "pharmacist")),
) -> dict[str, Any]:
    sales = db.get_sales_history_df(100)
    return {"sales": sales.to_dict(orient="records")}


@app.post("/api/dispense")
def dispense(
    req: DispenseRequest,
    user: dict[str, Any] = Depends(require_roles("admin", "pharmacist")),
) -> dict[str, Any]:
    ok, msg = db.record_fefo_sale(
        sale_date=req.sale_date,
        medicine_name=req.medicine,
        quantity=req.quantity,
        dispensed_by=str(user.get("full_name", "Pharmacist")),
    )
    if not ok:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)
    return {"message": msg}


@app.post("/api/forecast")
def forecast(
    req: ForecastRequest,
    _: dict[str, Any] = Depends(require_roles("admin", "pharmacist", "inventory_manager")),
) -> dict[str, Any]:
    bundle = _get_bundle()
    mc: dict[str, int] = bundle["medicine_to_code"]
    dates = pd.date_range(date.fromisoformat(req.start_date), periods=req.horizon_days, freq="D")

    if req.medicine in mc:
        df_future = pd.DataFrame({"date": dates, "medicine": req.medicine})
        feat_df = add_calendar_features(df_future, mc)
        preds = np.clip(bundle["model"].predict(feat_df[bundle["features"]]), 0, None)
        rmse = float(bundle["rmse"])
        model_label = str(bundle["model_name"])
    else:
        # Newly added medicine not yet in 2-year ML training set: use SQLite sales or reorder baseline
        sales_df = db.get_sales_history_df(200)
        med_sales = sales_df[sales_df["medicine"] == req.medicine] if not sales_df.empty else pd.DataFrame()
        if not med_sales.empty:
            base_val = float(med_sales["quantity"].mean())
            rmse = max(2.0, round(base_val * 0.15, 2))
        else:
            meds_df = db.get_medicines_df()
            m_row = meds_df[meds_df["name"] == req.medicine]
            base_val = float(m_row["reorder_level"].iloc[0]) / 2.0 if not m_row.empty else 10.0
            rmse = 3.0
        feat_df = add_calendar_features(
            pd.DataFrame({"date": dates, "medicine": req.medicine}),
            {req.medicine: 0},
        )
        preds = np.array([base_val * (0.9 if w == 1 else 1.05) for w in feat_df["is_weekend"]], dtype=float)
        model_label = "Statistical Baseline (New Item)"

    feat_df["predicted"] = np.round(preds, 1)
    feat_df["upper"] = np.round(preds + 1.65 * rmse, 1)
    feat_df["lower"] = np.round(np.clip(preds - 1.65 * rmse, 0, None), 1)
    feat_df["date_str"] = feat_df["date"].dt.strftime("%Y-%m-%d")

    total_demand = float(feat_df["predicted"].sum())
    daily_avg = total_demand / req.horizon_days
    lead_demand = daily_avg * req.lead_time_days
    safety_stock = 1.65 * rmse * math.sqrt(req.horizon_days + req.lead_time_days)
    suggested_order = int(round(max(0.0, lead_demand + safety_stock + total_demand - req.current_stock)))

    expiry_capped = False
    if req.shelf_life_cap > 0:
        max_sellable = int(round(daily_avg * req.shelf_life_cap))
        if suggested_order + req.current_stock > max_sellable:
            suggested_order = max(0, max_sellable - req.current_stock)
            expiry_capped = True

    cdf = _get_clean_df()
    history: list[dict[str, Any]] = []
    if cdf is not None and not cdf.empty and req.medicine in mc:
        hist = cdf[cdf["medicine"] == req.medicine].sort_values("date").tail(30).copy()
        hist["date"] = hist["date"].dt.strftime("%Y-%m-%d")
        history = hist[["date", "quantity_sold"]].to_dict(orient="records")

    return {
        "summary": {
            "total_demand": round(total_demand, 1),
            "daily_avg": round(daily_avg, 1),
            "lead_demand": round(lead_demand, 1),
            "safety_stock": round(safety_stock, 1),
            "suggested_order": suggested_order,
            "expiry_capped": expiry_capped,
            "rmse": rmse,
            "model_name": model_label,
        },
        "schedule": feat_df[["date_str", "season", "is_holiday", "predicted", "lower", "upper"]]
        .rename(columns={"date_str": "date"})
        .to_dict(orient="records"),
        "history": history,
    }


_ANALYTICS_CACHE: dict[str, Any] = {"key": None, "data": None}


@app.get("/api/analytics")
def analytics(_: dict[str, Any] = Depends(require_roles("admin"))) -> dict[str, Any]:
    bundle = _get_bundle()
    cdf = _get_clean_df()
    cache_key = (
        _BUNDLE_CACHE["mtime"],
        bundle.get("model_name"),
        _CLEAN_CACHE["mtime"],
    )
    if _ANALYTICS_CACHE["key"] == cache_key and _ANALYTICS_CACHE["data"] is not None:
        return _ANALYTICS_CACHE["data"]

    test_eval = bundle["test_eval"].copy()
    test_eval["date"] = pd.to_datetime(test_eval["date"]).dt.strftime("%Y-%m-%d")

    seasonal: list[dict[str, Any]] = []
    if cdf is not None and not cdf.empty:
        seasonal = (
            cdf.groupby(["season", "medicine"], as_index=False)["quantity_sold"]
            .mean()
            .round(1)
            .to_dict(orient="records")
        )

    feature_importance: list[dict[str, Any]] = []
    model = bundle["model"]
    raw_imps = None
    if hasattr(model, "feature_importances_"):
        raw_imps = model.feature_importances_
    elif hasattr(model, "coef_"):
        coefs = np.abs(np.asarray(model.coef_, dtype=float))
        total = float(coefs.sum())
        raw_imps = coefs / total if total > 0 else coefs
    else:
        # HistGradientBoostingRegressor lacks .feature_importances_; use companion tree model on identical features
        avail = bundle.get("available_models", {})
        for fallback_name in ("Gradient Boosting", "Random Forest (Tuned)"):
            entry = avail.get(fallback_name)
            fb = entry.get("model") if isinstance(entry, dict) else entry
            if fb is not None and hasattr(fb, "feature_importances_"):
                raw_imps = fb.feature_importances_
                break

    if raw_imps is not None:
        feature_importance = [
            {"feature": f, "importance": round(float(imp), 4)}
            for f, imp in sorted(
                zip(bundle["features"], raw_imps),
                key=lambda x: x[1],
                reverse=True,
            )[:12]
        ]

    db_meds = db.get_medicines_df()["name"].tolist()
    all_medicines = sorted(set(bundle["medicines"]) | set(db_meds))

    payload = {
        "model_name": bundle["model_name"],
        "available_models": list(bundle.get("available_models", {}).keys()),
        "rmse": float(bundle["rmse"]),
        "metrics": bundle["metrics_df"].to_dict(orient="records"),
        "medicines": all_medicines,
        "test_eval": test_eval.to_dict(orient="records"),
        "seasonal": seasonal,
        "feature_importance": feature_importance,
    }
    _ANALYTICS_CACHE["key"] = cache_key
    _ANALYTICS_CACHE["data"] = payload
    return payload


@app.post("/api/analytics/select-model")
def select_model(
    req: SelectModelRequest,
    _: dict[str, Any] = Depends(require_roles("admin")),
) -> dict[str, Any]:
    bundle = _get_bundle()
    avail = bundle.get("available_models", {})
    if req.model_name not in avail:
        raise HTTPException(status_code=400, detail=f"Model '{req.model_name}' not available.")
    chosen = avail[req.model_name]
    bundle["model"] = chosen["model"]
    bundle["model_name"] = req.model_name
    bundle["rmse"] = float(chosen["rmse"])
    test_eval = bundle["test_eval"].copy()
    test_eval["predicted"] = chosen["test_preds"]
    bundle["test_eval"] = test_eval
    joblib.dump(bundle, MODEL_PATH)
    return {"message": f"Switched active model to {req.model_name}.", "model_name": req.model_name, "rmse": bundle["rmse"]}


@app.get("/api/invoices")
def get_invoices(
    _: dict[str, Any] = Depends(require_roles("admin", "pharmacist", "inventory_manager")),
) -> dict[str, Any]:
    return {"invoices": db.list_invoices()}


@app.post("/api/invoices")
def create_invoice(
    req: InvoiceCreateRequest,
    user: dict[str, Any] = Depends(require_roles("admin", "pharmacist")),
) -> dict[str, Any]:
    inv = db.create_manual_invoice(
        invoice_date=req.invoice_date,
        customer_ref=req.customer_ref,
        medicine=req.medicine,
        quantity=req.quantity,
        unit_price=req.unit_price,
        tax_pct=req.tax_pct,
        status_val=req.status,
        issued_by=str(user.get("full_name", "Pharmacist")),
    )
    return {"invoice": inv, "message": f"Created invoice {inv['invoice_no']}."}


@app.patch("/api/invoices/{invoice_id}")
def update_invoice_status(
    invoice_id: int,
    req: InvoiceStatusRequest,
    _: dict[str, Any] = Depends(require_roles("admin", "pharmacist")),
) -> dict[str, Any]:
    if not db.toggle_invoice_status(invoice_id, req.status):
        raise HTTPException(status_code=404, detail="Invoice not found.")
    return {"message": f"Invoice updated to {req.status}."}


@app.post("/api/retrain")
async def retrain(
    file: UploadFile = File(...),
    _: dict[str, Any] = Depends(require_roles("admin")),
) -> dict[str, Any]:
    fname = (file.filename or "").lower()
    allowed_exts = (".csv", ".xlsx", ".xls", ".xlsm")
    if not any(fname.endswith(ext) for ext in allowed_exts):
        raise HTTPException(
            status_code=400,
            detail="Only .csv, .xlsx, .xls, and .xlsm files are accepted.",
        )
    raw_bytes = await file.read()
    if len(raw_bytes) == 0 or len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Dataset file must be between 1 byte and 50 MB.")

    try:
        if fname.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(raw_bytes))
        else:
            df = pd.read_excel(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse uploaded dataset: {exc}") from exc

    cleaned, fmt = db.parse_imported_csv(df)
    if fmt != "sales" or cleaned.empty:
        raise HTTPException(
            status_code=400,
            detail="Dataset must contain date, medicine/drug_name, and quantity_sold columns.",
        )

    # Completely erase previous dataset & catalog before retraining on the new upload
    RAW_DATA_PATH.unlink(missing_ok=True)
    CLEAN_DATA_PATH.unlink(missing_ok=True)
    db.reset_dataset_catalog()

    RAW_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    cleaned.to_csv(RAW_DATA_PATH, index=False)
    bundle = train_and_evaluate(RAW_DATA_PATH, MODEL_PATH)
    _ANALYTICS_CACHE["data"] = None

    for med in bundle["medicines"]:
        sku = f"SKU-{med[:3].upper()}-{abs(hash(med)) % 1000:03d}"
        db.add_or_update_medicine(sku, med, "Imported Dataset", 35.0, 20.0, 20, 3, "Dataset Import")

    return {
        "message": f"Previous dataset erased. Retrained on {len(cleaned)} rows ({len(bundle['medicines'])} medicines).",
        "model_name": bundle["model_name"],
        "rmse": float(bundle["rmse"]),
    }


# ── Serve built React SPA on port 8000 when frontend/dist exists ─────────────
FRONTEND_DIST = Path(__file__).parent / "frontend" / "dist"
if (FRONTEND_DIST / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(
            FRONTEND_DIST / "index.html",
            headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
        )
