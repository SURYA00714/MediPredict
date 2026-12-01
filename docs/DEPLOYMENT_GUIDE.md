# MediPredict — 100% Free Cloud Deployment Guide (Vercel + Render + Neon Postgres)

Deploy **MediPredict** completely free using production-grade cloud services with zero expiring databases:

| Layer | Free Service | Why Chosen |
|---|---|---|
| **Frontend (React + Vite)** | **Vercel (Hobby Free)** | Instant global CDN, automatic HTTPS, zero-config Vite builds, SPA routing via [`frontend/vercel.json`](../frontend/vercel.json). |
| **Backend (FastAPI + ML)** | **Render (Free Web Service)** | Runs Python 3.12, `uvicorn`, and `scikit-learn` (`model.pkl`) directly from [`render.yaml`](../render.yaml). |
| **Database (PostgreSQL)** | **Neon Postgres (Free Tier)** | Permanent free serverless PostgreSQL (0.5 GB storage, **never expires** after 30 days unlike Render's free Postgres) — prevents data loss when Render's free instance sleeps. |

> **Local vs. Cloud Automatic Switching:** When `DATABASE_URL` is **not** set (local development), [`database.py`](../database.py) automatically uses local SQLite (`data/pharmacy.db`). When `DATABASE_URL` **is** set (on Render), it automatically uses **Neon PostgreSQL**.

---

## Step 1: Create Your Free Database on Neon Postgres

1. Go to **[https://neon.tech](https://neon.tech)** and sign in with GitHub (Free tier, no credit card required).
2. Click **Create Project**:
   - **Project Name**: `medipredict`
   - **Postgres Version**: `16` (or latest default)
   - **Region**: Pick the region closest to your Render backend (e.g., `US East (Ohio)` or `Singapore`).
3. Once created, open the **Connection Details** widget and copy the **Connection String** (Pooled or Direct). It looks like:
   ```text
   postgresql://neondb_owner:YOUR_PASSWORD@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```
4. Keep this `DATABASE_URL` handy for Step 2.

---

## Step 2: Deploy the FastAPI + ML Backend on Render (Free)

1. Push your latest code to GitHub (`SURYA00714/MediPredict`).
2. Go to **[https://dashboard.render.com](https://dashboard.render.com)** and sign in with GitHub.
3. **Option A (Recommended — Blueprint):**
   - Click **New +** &rarr; **Blueprint**.
   - Select your `MediPredict` repository. Render reads [`render.yaml`](../render.yaml) automatically.
   - When prompted for `DATABASE_URL`, paste your **Neon Postgres** connection string from Step 1.
   - Leave `CORS_ORIGINS` blank for now (all `https://*.vercel.app` domains are already permitted).
   - Click **Apply** and wait ~3–5 minutes for dependencies + `python train_model.py` to finish.
4. **Option B (Manual Web Service):**
   - Click **New +** &rarr; **Web Service** &rarr; connect `MediPredict`.
   - **Runtime**: `Python 3`
   - **Plan**: `Free`
   - **Build Command**: `pip install -r requirements.txt && python train_model.py`
   - **Start Command**: `uvicorn api:app --host 0.0.0.0 --port $PORT`
   - **Environment Variables**:
     - `PYTHON_VERSION` = `3.12.7`
     - `DATABASE_URL` = `<your Neon connection string>`
     - `MEDIPREDICT_SECRET` = `<any long random secret string>`
5. Once live, copy your Render URL (e.g., `https://medipredict-api.onrender.com`) and verify it in your browser:
   ```text
   https://medipredict-api.onrender.com/api/health
   ```
   You should see `{"status":"ok", ...}`.

---

## Step 3: Deploy the React Frontend on Vercel (Free)

1. Go to **[https://vercel.com](https://vercel.com)** and sign in with GitHub.
2. Click **Add New...** &rarr; **Project** and import `SURYA00714/MediPredict`.
3. Configure the build settings **exactly** as follows:
   - **Framework Preset**: `Vite`
   - **Root Directory**: Click **Edit** and select **`frontend`**
   - **Build Command**: `npm run build` (auto-detected)
   - **Output Directory**: `dist` (auto-detected)
4. Expand **Environment Variables** and add:
   - **Name**: `VITE_API_URL`
   - **Value**: `https://medipredict-api.onrender.com` *(your exact Render URL from Step 2, **no trailing slash**)*
5. Click **Deploy**. Vercel builds and gives you a live URL such as `https://medipredict.vercel.app`.

---

## Step 4: Verify Everything End-to-End

1. Open your Vercel URL (`https://your-app.vercel.app`).
2. Click **Open Clinical Portal** / **Sign In** and log in with `admin` / `admin123` (seeded automatically into Neon Postgres on startup!).
3. Verify:
   - **Dashboard**: Shows `₹` INR valuation, stock risk donut, and notes.
   - **Demand Forecast**: Predictions load from Render's ML model (`HistGradientBoosting`).
   - **Inventory & Batches**: Add a batch or test **Remove Qty (No Dispensing)** — refresh the page and confirm changes persist in Neon Postgres.
   - **ML Models**: View holdout benchmarks, forecast drivers, and upload `.csv` / `.xlsx` datasets up to 50 MB.
4. *(Optional)* If you attach a **custom domain** to Vercel (e.g. `https://app.mypharmacy.in`), add it to `CORS_ORIGINS` on Render (`https://app.mypharmacy.in`) and redeploy Render.

---

## Free-Tier Notes & Troubleshooting

- **Cold Starts on Render Free Tier**: Render spins down free web services after 15 minutes of inactivity. The first request after sleep takes ~30–50 seconds; subsequent requests are instant.
- **404 on Page Refresh in Vercel**: Handled automatically by [`frontend/vercel.json`](../frontend/vercel.json) rewrites (`/(.*) -> /index.html`). Make sure **Root Directory** is set to `frontend`.
- **Database Connection Errors**: Ensure your Neon `DATABASE_URL` includes `?sslmode=require` at the end.
