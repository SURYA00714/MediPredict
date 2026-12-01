# MediPredict — Seasonal Medicine Demand & Pharmacy Inventory Intelligence

**MediPredict** is a full-stack pharmacy operations, seasonal demand forecasting, and FEFO (First-Expire-First-Out) batch inventory intelligence platform powered by **classical Machine Learning** (`scikit-learn` & `statsmodels`), **FastAPI**, **SQLite (WAL mode)**, and **React + TypeScript + Three.js**.

> **Complete All-in-One Study Notes (PDF):** [`docs/MediPredict_Complete_Study_Notes.pdf`](docs/MediPredict_Complete_Study_Notes.pdf)  
> **Free Cloud Deployment Guide (Vercel + Render + Neon Postgres):** [`docs/DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md)  
> Includes full A–Z glossary, hardware & software requirements, system architecture, ER schema, input/output design, ML algorithms & formulas, marked screenshots of every page, and our phase-by-phase project journey.

---

## Key Features

- **Demand Forecasting & Reorder Intelligence**: Compares 6 classical models (`HistGradientBoosting`, `Gradient Boosting`, `Random Forest`, `Linear Regression`, `ARIMA (1,1,1)`, `Naive Baseline`) on 4-month holdout backtests, calculates 95% service-level safety stock, and recommends exact order quantities.
- **FEFO Multi-Batch Expiry Management**: Classifies batches into `Expired`, `Critical` (≤30d), `Warning` (31–90d), and `Safe` (>90d), and automatically deducts from the earliest-expiring valid batch during dispensing.
- **Non-Dispensing Stock & Product Removal**: Deduct damaged, expired, or mistyped batch quantities—or delete mistakenly entered products—with audit logging in `inventory_adjustments` without creating sales or invoice records.
- **Indian Rupee (`₹` / INR) Valuation & Tax Invoicing**: Tracks inventory value, expiry risk exposure, GST/tax invoices (auto-generated on FEFO dispensing or manually created), printable receipts, and CSV exports.
- **Role-Based Access Control (RBAC)**: JWT-authenticated portals for `admin`, `pharmacist`, and `inventory_manager`, plus Quick Notes and mobile-responsive card layouts.

---

## Visual Tour (Marked Screenshots)

| Dashboard (`₹` Valuation & Risk Donut) | Inventory & Non-Dispensing Removal |
|---|---|
| ![Dashboard](docs/annotated/03_dashboard_marked.png) | ![Inventory](docs/annotated/05_inventory_marked.png) |

| Demand Forecast & Reorder | ML Models & Holdout Benchmark |
|---|---|
| ![Forecast](docs/annotated/04_forecasting_marked.png) | ![ML Models](docs/annotated/07_analytics_marked.png) |

---

## Tech Stack

- **Backend**: Python 3.12, FastAPI, Uvicorn, Pydantic v2, SQLite 3 (WAL mode), PBKDF2-SHA256 + JWT auth
- **ML Engine**: `scikit-learn`, `statsmodels`, `pandas`, `numpy`, `joblib`
- **Frontend**: React 18, TypeScript, Vite 5, Tailwind CSS, React Hook Form, Zod, Recharts, Three.js / React Three Fiber

---

## Quick Start

### 1. Backend & ML Setup
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python ml_engine.py          # trains & saves models/model.pkl
```

### 2. Frontend Build
```bash
cd frontend
npm install
npm run build
cd ..
```

### 3. Run Application
```bash
.venv/bin/uvicorn api:app --reload --port 8000
```
Open `http://127.0.0.1:8000` in your browser.

### Demo RBAC Accounts
| Role | Username | Password |
|---|---|---|
| **Admin** | `admin` | `admin123` |
| **Pharmacist** | `pharmacist` | `pharma123` |
| **Inventory Manager** | `inventory` | `stock123` |
