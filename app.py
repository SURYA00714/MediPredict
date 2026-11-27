"""MediPredict — Enterprise Pharmacy Intelligence & Demand Forecasting System.

Complete with:
- Public Landing Page featuring an interactive 3D Three.js Molecular & Supply-Chain Hero Visualization
- Clinical Role-Based Access Control (RBAC):
    * Administrator: Full control, inventory audit, model training, financial liability
    * Pharmacist: Prescription dispensing (FEFO), daily demand forecasting, schedule export
    * Inventory Manager: Goods receipt, batch creation, shelf-life monitoring, supplier ordering
- Clinical Healthcare Design System (Teal / Cyan / Emerald elevations inspired by Figma Medical Dashboard)
"""

from __future__ import annotations

import math
from datetime import date, timedelta
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st
import streamlit.components.v1 as components

import database as db
from features import add_calendar_features
from train_model import CLEAN_DATA_PATH, MODEL_PATH, RAW_DATA_PATH, train_and_evaluate

st.set_page_config(
    page_title="MediPredict | Clinical Inventory & AI-Free Intelligence",
    page_icon="🩺",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ── Session State Setup for RBAC ──────────────────────────────────────────────
if "authenticated" not in st.session_state:
    st.session_state.authenticated = False
if "user" not in st.session_state:
    st.session_state.user = None
if "active_nav" not in st.session_state:
    st.session_state.active_nav = "Landing"

# ── Clinical & 3D Web Design System CSS ───────────────────────────────────────
_CSS = """
<style>
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700&display=swap');

html, body, [class*="css"] {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    color: #0F1923;
}
.stApp {
    background: #F0F4F8;
}
.block-container {
    padding: 1.2rem 2.2rem 3rem 2.2rem;
    max-width: 1420px;
}
#MainMenu, footer, header { visibility: hidden; }

/* ── Deep Clinical Sidebar (Figma node 88:988 #0D3B3E) ── */
section[data-testid="stSidebar"] {
    background: #0D3B3E !important;
    border-right: 1px solid rgba(255, 255, 255, 0.08);
}
section[data-testid="stSidebar"] * {
    color: #E2E8F0 !important;
}
section[data-testid="stSidebar"] [data-testid="stRadio"] > div {
    gap: 6px;
}
section[data-testid="stSidebar"] [data-testid="stRadio"] label {
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 0.88rem;
    font-weight: 500;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    background: transparent;
    border: 1px solid transparent;
}
section[data-testid="stSidebar"] [data-testid="stRadio"] label:hover {
    background: rgba(255, 255, 255, 0.08);
    transform: translateX(2px);
}
section[data-testid="stSidebar"] [data-testid="stRadio"] label:has(input:checked) {
    background: rgba(255, 255, 255, 0.14) !important;
    border: 1px solid rgba(255, 255, 255, 0.22) !important;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
}
section[data-testid="stSidebar"] [data-testid="stRadio"] label:has(input:checked) p {
    color: #38BDF8 !important;
    font-weight: 700;
}

/* ── Clinical Top Bar ── */
.top-bar-clinical {
    background: #FFFFFF;
    border: 1px solid #E8EDF3;
    border-radius: 12px;
    padding: 12px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    box-shadow: 0 4px 16px -2px rgba(15, 25, 35, 0.04), 0 1px 3px rgba(0, 0, 0, 0.02);
    margin-bottom: 1.5rem;
}
.brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 800;
    font-size: 1.25rem;
    letter-spacing: -0.02em;
    color: #0D3B3E;
}
.brand-pill span { color: #0E7490; }
.live-status-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #ECFDF5;
    border: 1px solid #A7F3D0;
    color: #065F46;
    padding: 4px 12px;
    border-radius: 9999px;
    font-size: 0.78rem;
    font-weight: 600;
}
.role-badge {
    background: #E0F2FE;
    border: 1px solid #BAE6FD;
    color: #0369A1;
    padding: 3px 10px;
    border-radius: 6px;
    font-size: 0.76rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
}
.pulse-dot {
    width: 8px;
    height: 8px;
    background: #10B981;
    border-radius: 50%;
    box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.25);
}

/* Metric Widgets */
[data-testid="stMetric"] {
    background: #FFFFFF;
    border: 1px solid #E8EDF3;
    border-radius: 14px;
    padding: 16px 20px;
    box-shadow: 0 4px 16px -2px rgba(13, 59, 62, 0.05), 0 1px 2px rgba(0,0,0,0.02);
    transition: transform 0.15s ease;
}
[data-testid="stMetric"]:hover {
    transform: translateY(-2px);
}
[data-testid="stMetricLabel"] {
    font-size: 0.78rem !important;
    font-weight: 700 !important;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #64748B !important;
}
[data-testid="stMetricValue"] {
    font-size: 1.7rem !important;
    font-weight: 800 !important;
    color: #0F1923 !important;
    letter-spacing: -0.02em;
}

/* Tables & Cards */
[data-testid="stDataFrame"] {
    background: #FFFFFF;
    border: 1px solid #E8EDF3;
    border-radius: 12px;
    padding: 8px;
    box-shadow: 0 4px 16px -2px rgba(13, 59, 62, 0.04);
}

/* Primary Button */
.stButton > button[kind="primary"] {
    background: linear-gradient(135deg, #0E7490 0%, #0D3B3E 100%);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 8px;
    font-weight: 600;
    font-size: 0.88rem;
    box-shadow: 0 4px 12px rgba(14, 116, 144, 0.25);
    color: white;
    transition: all 0.2s ease;
}
.stButton > button[kind="primary"]:hover {
    box-shadow: 0 6px 16px rgba(14, 116, 144, 0.35);
    transform: translateY(-1px);
}

/* Alerts */
.clinical-alert {
    padding: 14px 18px;
    border-radius: 10px;
    border-left: 4px solid;
    margin-bottom: 1.2rem;
    font-size: 0.9rem;
}
.clinical-alert-danger { background: #FEF2F2; border-color: #EF4444; color: #991B1B; }
.clinical-alert-warning { background: #FFFBEB; border-color: #F59E0B; color: #92400E; }
.clinical-alert-success { background: #ECFDF5; border-color: #10B981; color: #065F46; }

/* Titles */
.page-title {
    font-size: 1.75rem;
    font-weight: 800;
    color: #0F1923;
    letter-spacing: -0.02em;
    margin: 0;
}
.page-subtitle {
    font-size: 0.88rem;
    color: #64748B;
    margin: 2px 0 1.2rem 0;
}
.section-heading {
    font-size: 1.1rem;
    font-weight: 700;
    color: #0F1923;
    margin: 1rem 0 0.6rem 0;
}
</style>
"""
st.markdown(_CSS, unsafe_allow_html=True)

_PLOT_LAYOUT = dict(
    font=dict(family="Inter, sans-serif", size=12, color="#0F1923"),
    paper_bgcolor="#FFFFFF",
    plot_bgcolor="#FFFFFF",
    margin=dict(l=20, r=20, t=40, b=20),
    hovermode="x unified",
    legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1, font=dict(size=11)),
    xaxis=dict(gridcolor="#F1F5F9", linecolor="#E8EDF3", zeroline=False),
    yaxis=dict(gridcolor="#F1F5F9", linecolor="#E8EDF3", zeroline=False),
)
_CLINICAL_PALETTE = ["#0E7490", "#10B981", "#6366F1", "#F59E0B", "#EF4444"]


# ── Helpers ──────────────────────────────────────────────────────────────────
@st.cache_resource
def _load_bundle(path: Path) -> dict | None:
    return joblib.load(path) if path.exists() else None


@st.cache_data
def _load_clean(path: Path) -> pd.DataFrame | None:
    return pd.read_csv(path, parse_dates=["date"]) if path.exists() else None


def _avg_demand_map(cdf: pd.DataFrame | None) -> dict[str, float]:
    if cdf is None or cdf.empty:
        return {}
    cutoff = cdf["date"].max() - pd.Timedelta(days=30)
    return cdf[cdf["date"] >= cutoff].groupby("medicine")["quantity_sold"].mean().to_dict()


def _forecast(bundle: dict, medicine: str, start: date, days: int) -> pd.DataFrame:
    dates = pd.date_range(start, periods=days, freq="D")
    df = pd.DataFrame({"date": dates, "medicine": medicine})
    mc = bundle["medicine_to_code"]
    if medicine not in mc:
        raise ValueError(f"'{medicine}' is not in trained model.")
    feat_df = add_calendar_features(df, mc)
    preds = np.clip(bundle["model"].predict(feat_df[bundle["features"]]), 0, None)
    rmse = float(bundle["rmse"])
    feat_df["predicted"] = np.round(preds, 1)
    feat_df["upper"] = np.round(preds + 1.65 * rmse, 1)
    feat_df["lower"] = np.round(np.clip(preds - 1.65 * rmse, 0, None), 1)
    return feat_df[["date", "medicine", "season", "is_holiday", "predicted", "lower", "upper"]]


def render_topbar(active_page: str) -> None:
    user_info = st.session_state.user or {"full_name": "Guest", "role": "Visitor"}
    st.markdown(
        f"""
        <div class="top-bar-clinical">
            <div class="brand-pill">
                🩺 <span>Medi</span>Predict <span style="font-size:0.85rem; font-weight:600; color:#64748B;">/ {active_page}</span>
            </div>
            <div style="display:flex; align-items:center; gap:16px;">
                <div class="role-badge">{user_info['role'].replace('_', ' ')}</div>
                <div style="font-size:0.85rem; font-weight:600; color:#0F1923;">{user_info['full_name']}</div>
                <div class="live-status-chip">
                    <div class="pulse-dot"></div>
                    FEFO Protocol Active
                </div>
            </div>
        </div>
        """,
        unsafe_allow_html=True,
    )


# ── PAGE 1: PUBLIC LANDING PAGE (WITH 3D HERO VISUALIZATION) ─────────────────
def render_landing_page() -> None:
    # 3D Three.js Interactive Hero Canvas
    three_hero_html = """
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
      <style>
        body { margin: 0; overflow: hidden; background: #0D3B3E; font-family: sans-serif; }
        #canvas-container { width: 100%; height: 380px; position: relative; }
        .hero-overlay {
            position: absolute;
            top: 24px;
            left: 32px;
            color: #FFFFFF;
            z-index: 10;
            pointer-events: none;
        }
        .hero-title { font-size: 28px; font-weight: 800; margin: 0; letter-spacing: -0.5px; }
        .hero-title span { color: #38BDF8; }
        .hero-sub { font-size: 14px; color: #94A3B8; margin-top: 6px; max-width: 520px; line-height: 1.5; }
        .hero-badge { display: inline-block; background: rgba(56, 189, 248, 0.15); border: 1px solid #38BDF8; color: #38BDF8; font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 9999px; margin-bottom: 8px; }
      </style>
    </head>
    <body>
      <div id="canvas-container">
        <div class="hero-overlay">
            <div class="hero-badge">3D SUPPLY-CHAIN & PHARMACEUTICAL TOPOLOGY</div>
            <h1 class="hero-title">MediPredict <span>Clinical Intelligence</span></h1>
            <p class="hero-sub">Predict seasonal hospital and retail pharmacy demand, mathematically eliminate expiry write-offs, and automate FEFO dispensing with zero AI dependencies.</p>
        </div>
      </div>
      <script>
        const container = document.getElementById('canvas-container');
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
        camera.position.z = 22;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(window.devicePixelRatio);
        container.appendChild(renderer.domElement);

        // Ambient & Directional Lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
        scene.add(ambientLight);
        const dirLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
        dirLight.position.set(10, 15, 10);
        scene.add(dirLight);

        // Central 3D Molecular Capsule Lattice
        const group = new THREE.Group();
        scene.add(group);
        group.position.set(7, 0, 0);

        // Core Icosahedron Wireframe
        const geom = new THREE.IcosahedronGeometry(7, 1);
        const matWire = new THREE.MeshStandardMaterial({ color: 0x0E7490, wireframe: true, transparent: true, opacity: 0.35 });
        const sphereMesh = new THREE.Mesh(geom, matWire);
        group.add(sphereMesh);

        // Pharmaceutical Molecular Nodes
        const nodeGeom = new THREE.SphereGeometry(0.45, 16, 16);
        const nodeMatCyan = new THREE.MeshStandardMaterial({ color: 0x38BDF8, roughness: 0.2, metalness: 0.8 });
        const nodeMatEmerald = new THREE.MeshStandardMaterial({ color: 0x10B981, roughness: 0.2, metalness: 0.8 });

        const nodeCount = 28;
        const nodes = [];
        for (let i = 0; i < nodeCount; i++) {
            const phi = Math.acos(-1 + (2 * i) / nodeCount);
            const theta = Math.sqrt(nodeCount * Math.PI) * phi;
            const r = 6.2;
            const mesh = new THREE.Mesh(nodeGeom, i % 2 === 0 ? nodeMatCyan : nodeMatEmerald);
            mesh.position.set(
                r * Math.cos(theta) * Math.sin(phi),
                r * Math.sin(theta) * Math.sin(phi),
                r * Math.cos(phi)
            );
            group.add(mesh);
            nodes.push(mesh);
        }

        // Inner Rotating Torus Knot (Pharmacological Helix)
        const knotGeom = new THREE.TorusKnotGeometry(3, 0.45, 96, 16);
        const knotMat = new THREE.MeshStandardMaterial({ color: 0x10B981, roughness: 0.3, metalness: 0.6 });
        const knot = new THREE.Mesh(knotGeom, knotMat);
        group.add(knot);

        // Interactive Mouse Movement
        let mouseX = 0, mouseY = 0;
        document.addEventListener('mousemove', (e) => {
            const rect = container.getBoundingClientRect();
            mouseX = ((e.clientX - rect.left) / container.clientWidth) * 2 - 1;
            mouseY = -(((e.clientY - rect.top) / container.clientHeight) * 2 - 1);
        });

        function animate() {
            requestAnimationFrame(animate);
            group.rotation.y += 0.005;
            group.rotation.x += 0.002;
            knot.rotation.y -= 0.008;

            group.rotation.y += (mouseX * 0.5 - group.rotation.y) * 0.05;
            group.rotation.x += (-mouseY * 0.3 - group.rotation.x) * 0.05;

            renderer.render(scene, camera);
        }
        animate();

        window.addEventListener('resize', () => {
            camera.aspect = container.clientWidth / container.clientHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(container.clientWidth, container.clientHeight);
        });
      </script>
    </body>
    </html>
    """
    components.html(three_hero_html, height=390)

    st.markdown("### Why Modern Pharmacies Choose MediPredict")
    st.caption("Engineered specifically for clinical pharmacists, inventory controllers, and hospital administrators.")

    f1, f2, f3 = st.columns(3)
    with f1:
        st.markdown(
            """
            <div class="med-card-3d">
                <div style="font-size: 1.8rem; margin-bottom:8px;">📈</div>
                <div style="font-size:1.05rem; font-weight:700; color:#0F1923;">Seasonal Demand Forecasting</div>
                <div style="font-size:0.85rem; color:#64748B; margin-top:6px; line-height:1.5;">
                    Proven scikit-learn algorithms (Tuned Random Forest, Linear Regression, ARIMA) time-tested on holdout test datasets to predict exact unit velocity per season and holiday.
                </div>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with f2:
        st.markdown(
            """
            <div class="med-card-3d">
                <div style="font-size: 1.8rem; margin-bottom:8px;">🛡️</div>
                <div style="font-size:1.05rem; font-weight:700; color:#0F1923;">FEFO & Multi-Batch Expiry Control</div>
                <div style="font-size:0.85rem; color:#64748B; margin-top:6px; line-height:1.5;">
                    Strict First-Expire-First-Out dispensing logic ensures older valid batches are cleared first. Expired lots are automatically barred from dispensing.
                </div>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with f3:
        st.markdown(
            """
            <div class="med-card-3d">
                <div style="font-size: 1.8rem; margin-bottom:8px;">📦</div>
                <div style="font-size:1.05rem; font-weight:700; color:#0F1923;">Mathematical Safety Stock</div>
                <div style="font-size:0.85rem; color:#64748B; margin-top:6px; line-height:1.5;">
                    Safety buffer = 1.65 × RMSE × √(horizon + lead time). Prevents costly hospital stock-outs while enforcing shelf-life purchase caps.
                </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.markdown("---")
    st.markdown("### Role-Based Access Control (RBAC) Architecture")
    r1, r2, r3 = st.columns(3)
    with r1:
        st.markdown(
            """
            <div style="background:#FFFFFF; border:1px solid #E8EDF3; border-radius:10px; padding:16px;">
                <span class="role-badge">Administrator</span>
                <p style="font-weight:700; margin:8px 0 4px 0;">Executive Command & Governance</p>
                <p style="font-size:0.82rem; color:#64748B;">Executive dashboard, inventory risk valuation, model holdout benchmarks, and automated CSV retraining.</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with r2:
        st.markdown(
            """
            <div style="background:#FFFFFF; border:1px solid #E8EDF3; border-radius:10px; padding:16px;">
                <span class="role-badge">Pharmacist</span>
                <p style="font-weight:700; margin:8px 0 4px 0;">Dispensing Counter & POS</p>
                <p style="font-size:0.82rem; color:#64748B;">Direct prescription counter dispensing with instant FEFO batch deduction, stock-out lookup, and demand forecast schedules.</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with r3:
        st.markdown(
            """
            <div style="background:#FFFFFF; border:1px solid #E8EDF3; border-radius:10px; padding:16px;">
                <span class="role-badge">Inventory Manager</span>
                <p style="font-weight:700; margin:8px 0 4px 0;">Inbound Shipments & Batches</p>
                <p style="font-size:0.82rem; color:#64748B;">Batch lot registration, shelf-life monitoring, supplier lead times, and purchase order recommendations.</p>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.markdown("<br>", unsafe_allow_html=True)
    c_btn1, c_btn2, _ = st.columns([1.2, 1.2, 3])
    with c_btn1:
        if st.button("Access Portal / Sign In", type="primary", use_container_width=True):
            st.session_state.active_nav = "Login"
            st.rerun()


# ── PAGE 2: SECURE RBAC LOGIN PAGE ───────────────────────────────────────────
def render_login_page() -> None:
    st.markdown('<div class="page-title">Healthcare Professional Sign In</div>', unsafe_allow_html=True)
    st.markdown('<div class="page-subtitle">Select your clinical role or enter your institutional credentials to continue.</div>', unsafe_allow_html=True)

    c_left, c_right = st.columns([1.1, 1.3])
    with c_left:
        st.markdown("#### Enter Credentials")
        with st.form("login_form"):
            uname = st.text_input("Username", placeholder="e.g., admin, pharmacist, inventory")
            pword = st.text_input("Password", type="password")
            submit = st.form_submit_button("Authenticate", type="primary", use_container_width=True)

            if submit:
                user = db.authenticate_user(uname, pword)
                if user:
                    st.session_state.authenticated = True
                    st.session_state.user = user
                    st.session_state.active_nav = "Dashboard"
                    st.success(f"Welcome back, {user['full_name']}!")
                    st.rerun()
                else:
                    st.error("Invalid username or password. Check demo credentials on the right.")

    with c_right:
        st.markdown("#### Instant Demo Access (Pre-Configured RBAC Roles)")
        st.caption("Click any persona below to auto-authenticate with pre-configured role permissions:")

        d1, d2, d3 = st.columns(3)
        with d1:
            st.markdown(
                """
                <div style="background:#FFFFFF; border:1px solid #E8EDF3; border-radius:10px; padding:12px; margin-bottom:8px;">
                    <div class="role-badge">Admin</div>
                    <div style="font-size:0.85rem; font-weight:700; margin-top:4px;">Dr. Sarah Mitchell</div>
                    <div style="font-size:0.75rem; color:#64748B;">User: <code>admin</code><br>Pass: <code>admin123</code></div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            if st.button("Login as Admin", use_container_width=True):
                user = db.authenticate_user("admin", "admin123")
                st.session_state.authenticated = True
                st.session_state.user = user
                st.session_state.active_nav = "Dashboard"
                st.rerun()

        with d2:
            st.markdown(
                """
                <div style="background:#FFFFFF; border:1px solid #E8EDF3; border-radius:10px; padding:12px; margin-bottom:8px;">
                    <div class="role-badge">Pharmacist</div>
                    <div style="font-size:0.85rem; font-weight:700; margin-top:4px;">Alex Chen, PharmD</div>
                    <div style="font-size:0.75rem; color:#64748B;">User: <code>pharmacist</code><br>Pass: <code>pharma123</code></div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            if st.button("Login as Pharmacist", use_container_width=True):
                user = db.authenticate_user("pharmacist", "pharma123")
                st.session_state.authenticated = True
                st.session_state.user = user
                st.session_state.active_nav = "Dispensing"
                st.rerun()

        with d3:
            st.markdown(
                """
                <div style="background:#FFFFFF; border:1px solid #E8EDF3; border-radius:10px; padding:12px; margin-bottom:8px;">
                    <div class="role-badge">Inv. Manager</div>
                    <div style="font-size:0.85rem; font-weight:700; margin-top:4px;">Marcus Vance</div>
                    <div style="font-size:0.75rem; color:#64748B;">User: <code>inventory</code><br>Pass: <code>stock123</code></div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            if st.button("Login as Inv. Manager", use_container_width=True):
                user = db.authenticate_user("inventory", "stock123")
                st.session_state.authenticated = True
                st.session_state.user = user
                st.session_state.active_nav = "Inventory"
                st.rerun()

        st.markdown("<br>", unsafe_allow_html=True)
        if st.button("← Back to Landing Page"):
            st.session_state.active_nav = "Landing"
            st.rerun()


# ── PAGE 3: EXECUTIVE MEDICAL DASHBOARD ──────────────────────────────────────
def render_dashboard(inv: pd.DataFrame, batches: pd.DataFrame, cdf: pd.DataFrame | None) -> None:
    render_topbar("Executive Overview")
    st.markdown('<div class="page-title">Medical Inventory & Demand Command Center</div>', unsafe_allow_html=True)
    st.markdown('<div class="page-subtitle">Real-time prescription supply chain, expiry exposure, and dynamic reorder alerts.</div>', unsafe_allow_html=True)

    total_meds = len(inv)
    healthy_meds = int((inv["Stock-Out Risk"] == "Low").sum())
    reorder_needed = int(inv["Status"].eq("REORDER").sum())
    stock_value = float(inv["Stock Value ($)"].sum())
    risk_value = float(inv["Value at Risk ($)"].sum())

    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Active Medicines", total_meds, delta=f"{healthy_meds} healthy stock")
    k2.metric("Procurement Alerts", reorder_needed, delta="Immediate order" if reorder_needed else "Stocked", delta_color="inverse" if reorder_needed else "normal")
    k3.metric("Inventory Asset Value", f"${stock_value:,.2f}", delta=f"{int(inv['Usable Stock'].sum())} units available")
    k4.metric("Liability at Risk", f"${risk_value:,.2f}", delta=f"{int(inv['Expired'].sum())} expired units", delta_color="inverse" if risk_value > 0 else "normal")

    high_risk = inv[inv["Stock-Out Risk"] == "High"]
    critical_batches = batches[batches["status"].isin(["Critical", "Expired"])] if not batches.empty else pd.DataFrame()

    if not high_risk.empty:
        names = ", ".join(high_risk["Medicine"].tolist())
        st.markdown(
            f"""
            <div class="clinical-alert clinical-alert-danger">
                <strong>Critical Stock Warning:</strong> Medicines with less than supplier lead-time coverage: <b>{names}</b>. Reorder required immediately.
            </div>
            """,
            unsafe_allow_html=True,
        )

    if not critical_batches.empty:
        exp_n = int((critical_batches["status"] == "Expired").sum())
        crit_n = int((critical_batches["status"] == "Critical").sum())
        notes = []
        if exp_n:
            notes.append(f"{exp_n} batch(es) EXPIRED")
        if crit_n:
            notes.append(f"{crit_n} batch(es) nearing expiry within 30 days")
        st.markdown(
            f"""
            <div class="clinical-alert clinical-alert-warning">
                <strong>Expiry Protocol Alert:</strong> {', '.join(notes)}. Expired batches are automatically locked from dispensing.
            </div>
            """,
            unsafe_allow_html=True,
        )

    col_l, col_r = st.columns([1.5, 1.0])
    with col_l:
        st.markdown('<div class="section-heading">Pharmaceutical Inventory Ledger</div>', unsafe_allow_html=True)
        cols = ["sku", "Medicine", "Category", "Usable Stock", "Reorder Level", "Days of Cover", "Stock-Out Risk", "Status", "Value at Risk ($)"]
        st.dataframe(inv[cols], use_container_width=True, hide_index=True, height=290)
        st.download_button(
            "Export Audit Log (CSV)",
            inv.to_csv(index=False).encode(),
            f"medical_inventory_{date.today()}.csv",
            "text/csv",
        )

    with col_r:
        st.markdown('<div class="section-heading">Days of Cover by Medicine</div>', unsafe_allow_html=True)
        fig_bar = px.bar(
            inv.sort_values("Days of Cover"),
            x="Days of Cover",
            y="Medicine",
            color="Stock-Out Risk",
            color_discrete_map={"Low": "#10B981", "Medium": "#F59E0B", "High": "#EF4444"},
            orientation="h",
        )
        fig_bar.update_layout(**_PLOT_LAYOUT, height=290)
        st.plotly_chart(fig_bar, use_container_width=True)

    if cdf is not None and not cdf.empty:
        st.markdown('<div class="section-heading">Dispensing Velocity Trend (Past 60 Days)</div>', unsafe_allow_html=True)
        recent = cdf[cdf["date"] >= cdf["date"].max() - pd.Timedelta(days=60)]
        fig_vel = px.line(
            recent,
            x="date",
            y="quantity_sold",
            color="medicine",
            color_discrete_sequence=_CLINICAL_PALETTE,
            labels={"quantity_sold": "Units Sold", "date": "Date", "medicine": "Medicine"},
        )
        fig_vel.update_layout(**_PLOT_LAYOUT, height=260)
        fig_vel.update_traces(line_width=2.5)
        st.plotly_chart(fig_vel, use_container_width=True)


# ── PAGE 4: DEMAND FORECASTING & REORDER CALCULATION ─────────────────────────
def render_forecasting(bundle: dict, inv: pd.DataFrame, cdf: pd.DataFrame | None) -> None:
    render_topbar("Demand Forecasting")
    st.markdown('<div class="page-title">Seasonal Demand Prediction & Order Optimization</div>', unsafe_allow_html=True)
    st.markdown('<div class="page-subtitle">Algorithmic safety-stock modeling incorporating supplier lead time and calendar seasonality.</div>', unsafe_allow_html=True)

    medicines = bundle["medicines"]
    rmse = float(bundle["rmse"])

    c1, c2, c3, c4 = st.columns([1.5, 1, 1, 1])
    with c1:
        med = st.selectbox("Medicine to Forecast", medicines)
    m_info = inv[inv["Medicine"] == med]
    default_lead = int(m_info["Lead Time (d)"].iloc[0]) if not m_info.empty else 3
    live_usable = int(m_info["Usable Stock"].iloc[0]) if not m_info.empty else 0
    unit_cost = float(m_info["Unit Price ($)"].iloc[0]) if not m_info.empty else 5.0

    with c2:
        start_dt = st.date_input("Forecast Start Date", value=date.today())
    with c3:
        horizon = st.selectbox("Forecast Horizon", [7, 14, 21, 30], index=0)
    with c4:
        lead_time = st.number_input("Supplier Lead Time (Days)", 1, 45, default_lead)

    c_s1, c_s2 = st.columns(2)
    with c_s1:
        current_stock = st.number_input("Usable Non-Expired Stock", 0, 99999, live_usable, step=5)
    with c_s2:
        shelf_life_cap = st.number_input("Maximum Shelf-Life Cap (Days, 0 = off)", 0, 365, 0, step=5)

    try:
        fc = _forecast(bundle, med, start_dt, int(horizon))
    except Exception as exc:
        st.error(f"Prediction error: {exc}")
        return

    total_forecast = float(fc["predicted"].sum())
    daily_avg = total_forecast / int(horizon)
    lead_demand = daily_avg * int(lead_time)
    safety_stock = 1.65 * rmse * math.sqrt(int(horizon) + int(lead_time))
    suggested_order = int(round(max(0.0, lead_demand + safety_stock + total_forecast - current_stock)))

    capped = False
    if shelf_life_cap > 0:
        max_sellable = int(round(daily_avg * shelf_life_cap))
        if suggested_order + current_stock > max_sellable:
            suggested_order = max(0, max_sellable - current_stock)
            capped = True

    st.markdown("---")
    m1, m2, m3, m4, m5 = st.columns(5)
    m1.metric("Predicted Total Demand", f"{total_forecast:.0f} units", f"{daily_avg:.1f}/day avg")
    m2.metric("Lead-Time Buffer", f"{lead_demand:.0f} units", f"{lead_time} days lead")
    m3.metric("Safety Buffer (95%)", f"{safety_stock:.0f} units", f"RMSE: {rmse:.1f}")
    m4.metric("Recommended Purchase", f"{suggested_order} units")
    m5.metric("Est. Order PO Value", f"${suggested_order * unit_cost:,.2f}")

    if suggested_order == 0:
        st.markdown(
            f"""
            <div class="clinical-alert clinical-alert-success">
                <strong>Inventory Sufficient:</strong> Existing stock of {current_stock} units comfortably satisfies the {horizon}-day forecast period plus safety buffer.
            </div>
            """,
            unsafe_allow_html=True,
        )
    else:
        st.markdown(
            f"""
            <div class="clinical-alert clinical-alert-warning">
                <strong>Purchase Order Required:</strong> Place procurement order for <b>{suggested_order} units</b> of {med} to avoid stock-out.
            </div>
            """,
            unsafe_allow_html=True,
        )

    fig = go.Figure()
    if cdf is not None:
        hist = cdf[cdf["medicine"] == med].sort_values("date").tail(30)
        if not hist.empty:
            fig.add_trace(go.Scatter(
                x=hist["date"], y=hist["quantity_sold"],
                mode="lines", name="Historical Actuals (30d)",
                line=dict(color="#94A3B8", width=1.8),
            ))
    fig.add_trace(go.Scatter(
        x=pd.concat([fc["date"], fc["date"][::-1]]),
        y=pd.concat([fc["upper"], fc["lower"][::-1]]),
        fill="toself",
        fillcolor="rgba(14, 116, 144, 0.12)",
        line=dict(color="rgba(0,0,0,0)"),
        name="95% Statistical Confidence Band",
        hoverinfo="skip",
    ))
    fig.add_trace(go.Scatter(
        x=fc["date"], y=fc["predicted"],
        mode="lines+markers", name="Machine Learning Forecast",
        line=dict(color="#0E7490", width=2.8),
        marker=dict(size=6, color="#0D3B3E"),
    ))
    fig.update_layout(**_PLOT_LAYOUT, height=350, title=f"{med} — Predicted Demand Timeline ({horizon} Days)")
    st.plotly_chart(fig, use_container_width=True)

    st.markdown('<div class="section-heading">Detailed Daily Projection Schedule</div>', unsafe_allow_html=True)
    tbl = fc[["date", "season", "is_holiday", "predicted", "lower", "upper"]].copy()
    tbl["date"] = tbl["date"].dt.strftime("%Y-%m-%d")
    tbl.columns = ["Date", "Season", "Holiday", "Predicted Units", "Lower Bound (95%)", "Upper Bound (95%)"]
    st.dataframe(tbl, use_container_width=True, hide_index=True)
    st.download_button(
        "Export Forecast Plan (CSV)",
        tbl.to_csv(index=False).encode(),
        f"forecast_{med.lower().replace(' ', '_')}_{start_dt}.csv",
        "text/csv",
    )


# ── PAGE 5: MULTI-BATCH LEDGER & INBOUND SHIPMENTS ───────────────────────────
def render_inventory(batches: pd.DataFrame, meds: pd.DataFrame) -> None:
    render_topbar("Batch Expiry Management")
    st.markdown('<div class="page-title">Multi-Batch Ledger & Expiry Control</div>', unsafe_allow_html=True)
    st.markdown('<div class="page-subtitle">Track batch barcodes, expiry classifications, and register inbound shipments.</div>', unsafe_allow_html=True)

    col1, col2 = st.columns([1.5, 1.0])
    with col1:
        st.markdown('<div class="section-heading">Active Batch Ledger</div>', unsafe_allow_html=True)
        filters = st.multiselect(
            "Filter Condition",
            ["Expired", "Critical", "Warning", "Safe"],
            default=["Expired", "Critical", "Warning", "Safe"],
        )
        active_b = batches[batches["status"].isin(filters)] if not batches.empty else batches
        cols = ["medicine", "batch_no", "quantity", "expiry_date", "days_left", "status", "received_date"]
        st.dataframe(active_b[cols] if not active_b.empty else active_b, use_container_width=True, hide_index=True, height=360)
        if not active_b.empty:
            st.download_button(
                "Export Batch Report (CSV)",
                active_b.to_csv(index=False).encode(),
                f"batch_ledger_{date.today()}.csv",
                "text/csv",
            )

    with col2:
        st.markdown('<div class="section-heading">Receive Inbound Batch</div>', unsafe_allow_html=True)
        with st.form("batch_entry_form", clear_on_submit=True):
            known_meds = meds["name"].tolist() if not meds.empty else []
            choice = st.selectbox("Medicine", known_meds + ["+ Add New Medicine"])
            new_name = st.text_input("New Medicine Name (if not in catalog)") if choice == "+ Add New Medicine" else ""
            b_num = st.text_input("Batch Lot Number", placeholder="e.g., PCM-2608")
            qty = st.number_input("Units Received", min_value=1, value=50, step=10)
            exp_date = st.date_input("Expiry Date", value=date.today() + timedelta(days=180))
            category = st.text_input("Therapeutic Category", value="General")
            price = st.number_input("Selling Price ($)", min_value=0.1, value=5.0, step=0.5)
            cost = st.number_input("Cost Price ($)", min_value=0.0, value=3.0, step=0.5)
            supplier = st.text_input("Distributor / Supplier", value="Standard Pharma Dist.")

            if st.form_submit_button("Commit Batch to Inventory", type="primary", use_container_width=True):
                med_name = new_name.strip() if choice == "+ Add New Medicine" else choice
                if not med_name or not b_num.strip():
                    st.error("Medicine name and Batch Lot Number are required.")
                else:
                    sku = f"SKU-{med_name[:3].upper()}-{abs(hash(med_name)) % 1000:03d}"
                    db.add_or_update_medicine(sku, med_name, category, price, cost, 20, 3, supplier)
                    db.add_batch(med_name, b_num.strip(), int(qty), exp_date.isoformat())
                    st.success(f"Successfully registered {qty} units of {med_name} (Batch {b_num}).")
                    st.rerun()


# ── PAGE 6: FEFO DISPENSING COUNTER ──────────────────────────────────────────
def render_dispensing(inv: pd.DataFrame) -> None:
    render_topbar("Dispensing Counter")
    st.markdown('<div class="page-title">Prescription Dispensing & FEFO Execution</div>', unsafe_allow_html=True)
    st.markdown('<div class="page-subtitle">Enforces First-Expire-First-Out dispensing to eliminate expiry waste and protect patient health.</div>', unsafe_allow_html=True)

    left, right = st.columns([1.0, 1.4])
    with left:
        st.markdown('<div class="section-heading">Dispense Prescription</div>', unsafe_allow_html=True)
        with st.form("dispense_form", clear_on_submit=True):
            s_date = st.date_input("Transaction Date", value=date.today())
            s_med = st.selectbox("Select Drug", inv["Medicine"].tolist())
            usable = int(inv.loc[inv["Medicine"] == s_med, "Usable Stock"].iloc[0])
            st.caption(f"Verified Non-Expired Stock: **{usable} units**")
            s_qty = st.number_input("Dispense Quantity", 1, max(usable, 1), min(5, max(usable, 1)), step=1)

            if st.form_submit_button("Execute Dispense (FEFO)", type="primary", use_container_width=True):
                dispenser = st.session_state.user["full_name"] if st.session_state.user else "Pharmacist"
                ok, msg = db.record_fefo_sale(s_date.isoformat(), s_med, int(s_qty), dispensed_by=dispenser)
                if ok:
                    st.success(msg)
                    st.cache_data.clear()
                    st.rerun()
                else:
                    st.error(msg)

    with right:
        st.markdown('<div class="section-heading">Recent Dispensing Audit Trail</div>', unsafe_allow_html=True)
        log = db.get_sales_history_df(50)
        if log.empty:
            st.info("No sales transactions recorded yet.")
        else:
            st.dataframe(
                log[["sale_id", "sale_date", "medicine", "category", "quantity", "unit_price", "total_amount", "dispensed_by"]],
                use_container_width=True,
                hide_index=True,
                height=380,
            )


# ── PAGE 7: MODEL BENCHMARKS & CSV RETRAIN ───────────────────────────────────
def render_analytics(bundle: dict, cdf: pd.DataFrame | None) -> None:
    render_topbar("Predictive Analytics")
    st.markdown('<div class="page-title">Machine Learning Algorithm Performance</div>', unsafe_allow_html=True)
    st.markdown('<div class="page-subtitle">Rigorous 4-month holdout evaluation comparing Random Forest, Linear Regression, Naive Baseline & ARIMA.</div>', unsafe_allow_html=True)

    st.markdown('<div class="section-heading">Model Error Benchmarks (Holdout Test Period)</div>', unsafe_allow_html=True)
    st.dataframe(bundle["metrics_df"], use_container_width=True, hide_index=True)

    st.markdown('<div class="section-heading">Holdout Actual vs. Predicted Validation</div>', unsafe_allow_html=True)
    sel = st.selectbox("Inspect Drug Backtest", bundle["medicines"])
    sub = bundle["test_eval"][bundle["test_eval"]["medicine"] == sel].sort_values("date")

    fig_bt = go.Figure()
    fig_bt.add_trace(go.Scatter(x=sub["date"], y=sub["quantity_sold"], mode="lines", name="Actual Demand", line=dict(color="#475569", width=2)))
    fig_bt.add_trace(go.Scatter(x=sub["date"], y=sub["predicted"], mode="lines", name=f"Predicted ({bundle['model_name']})", line=dict(color="#0E7490", width=2.5, dash="dot")))
    fig_bt.update_layout(**_PLOT_LAYOUT, height=300, title=f"Holdout Backtest — {sel}")
    st.plotly_chart(fig_bt, use_container_width=True)

    c1, c2 = st.columns(2)
    with c1:
        if cdf is not None and not cdf.empty:
            st.markdown('<div class="section-heading">Seasonal Demand Velocity</div>', unsafe_allow_html=True)
            seas = cdf.groupby(["season", "medicine"], as_index=False)["quantity_sold"].mean().round(1)
            fig_s = px.bar(
                seas, x="season", y="quantity_sold", color="medicine",
                barmode="group", color_discrete_sequence=_CLINICAL_PALETTE,
                labels={"quantity_sold": "Avg Daily Units", "season": "Season"}
            )
            fig_s.update_layout(**_PLOT_LAYOUT, height=280)
            st.plotly_chart(fig_s, use_container_width=True)

    with c2:
        model = bundle["model"]
        if hasattr(model, "feature_importances_"):
            st.markdown('<div class="section-heading">Random Forest Feature Importance</div>', unsafe_allow_html=True)
            fi = pd.DataFrame({"Feature": bundle["features"], "Importance": model.feature_importances_}).sort_values("Importance", ascending=True)
            fig_fi = px.bar(fi, x="Importance", y="Feature", orientation="h", color_discrete_sequence=["#0E7490"])
            fig_fi.update_layout(**_PLOT_LAYOUT, height=280)
            st.plotly_chart(fig_fi, use_container_width=True)

    st.markdown("---")
    st.markdown('<div class="section-heading">Import Real Pharmacy CSV & Retrain Model</div>', unsafe_allow_html=True)
    uploaded = st.file_uploader("Upload CSV (date, medicine, quantity_sold)", type=["csv"])
    if uploaded is not None:
        raw = pd.read_csv(uploaded)
        cleaned, fmt = db.parse_imported_csv(raw)
        st.caption(f"Detected format: **{fmt}** ({len(cleaned)} rows)")
        st.dataframe(cleaned.head(6), use_container_width=True, hide_index=True)
        if st.button("Save & Retrain Pipeline", type="primary"):
            if fmt != "sales":
                st.error("CSV must contain date, medicine/drug_name, and quantity columns.")
            else:
                RAW_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
                cleaned.to_csv(RAW_DATA_PATH, index=False)
                with st.spinner("Retraining Random Forest, Linear Regression & ARIMA models..."):
                    train_and_evaluate(RAW_DATA_PATH, MODEL_PATH)
                st.cache_resource.clear()
                st.cache_data.clear()
                st.success("Pipeline retrained successfully!")
                st.rerun()


# ── MAIN NAVIGATION ROUTER (RBAC ENFORCED) ───────────────────────────────────
def main() -> None:
    db.init_db()
    bundle = _load_bundle(MODEL_PATH)
    cdf = _load_clean(CLEAN_DATA_PATH)

    if bundle is None:
        st.error("`model.pkl` not found. Please run `python train_model.py` first.")
        st.stop()

    inv = db.get_inventory_risk_summary(_avg_demand_map(cdf))
    batches = db.get_batches_df()
    meds = db.get_medicines_df()

    # Determine permissible routes according to authentication status and role
    user = st.session_state.user
    role = user["role"] if user else None

    # Sidebar Navigation
    with st.sidebar:
        st.markdown(
            """
            <div style="padding: 10px 0 14px 0;">
                <div style="font-size:1.4rem; font-weight:800; color:#FFFFFF; letter-spacing:-0.02em;">
                    🩺 Medi<span style="color:#38BDF8;">Predict</span>
                </div>
                <div style="font-size:0.75rem; color:#94A3B8; text-transform:uppercase; letter-spacing:0.06em; margin-top:2px;">
                    Clinical Intelligence
                </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

        if not st.session_state.authenticated:
            nav_options = ["Landing", "Login"]
            selected_nav = st.radio("Navigation", nav_options, index=nav_options.index(st.session_state.active_nav) if st.session_state.active_nav in nav_options else 0)
            if selected_nav != st.session_state.active_nav:
                st.session_state.active_nav = selected_nav
                st.rerun()
            st.markdown("---")
            st.caption("Sign in to access authorized clinical and inventory tools.")
        else:
            # RBAC-controlled navigation options
            if role == "admin":
                allowed_pages = ["Dashboard", "Forecasting", "Inventory", "Dispensing", "Analytics"]
            elif role == "pharmacist":
                allowed_pages = ["Dispensing", "Forecasting", "Inventory"]
            elif role == "inventory_manager":
                allowed_pages = ["Inventory", "Forecasting", "Dashboard"]
            else:
                allowed_pages = ["Dashboard"]

            st.caption(f"Logged in as: **{user['full_name']}**")
            st.markdown(f"<span class='role-badge'>{role.replace('_', ' ')}</span>", unsafe_allow_html=True)
            st.markdown("<br>", unsafe_allow_html=True)

            current_idx = allowed_pages.index(st.session_state.active_nav) if st.session_state.active_nav in allowed_pages else 0
            chosen_page = st.radio("Authorized Modules", allowed_pages, index=current_idx)
            if chosen_page != st.session_state.active_nav:
                st.session_state.active_nav = chosen_page
                st.rerun()

            st.markdown("---")
            if st.button("Sign Out / Log Out", use_container_width=True):
                st.session_state.authenticated = False
                st.session_state.user = None
                st.session_state.active_nav = "Landing"
                st.rerun()

    # Route Execution
    current_page = st.session_state.active_nav

    if current_page == "Landing":
        render_landing_page()
    elif current_page == "Login":
        render_login_page()
    elif not st.session_state.authenticated:
        render_login_page()
    elif current_page == "Dashboard":
        if role not in ["admin", "inventory_manager"]:
            st.warning("Access restricted to Administrators & Inventory Managers.")
        else:
            render_dashboard(inv, batches, cdf)
    elif current_page == "Forecasting":
        render_forecasting(bundle, inv, cdf)
    elif current_page == "Inventory":
        render_inventory(batches, meds)
    elif current_page == "Dispensing":
        if role not in ["admin", "pharmacist"]:
            st.warning("Access restricted to Licensed Pharmacists & Administrators.")
        else:
            render_dispensing(inv)
    elif current_page == "Analytics":
        if role != "admin":
            st.warning("Algorithm retraining and holdout metrics are restricted to Administrators.")
        else:
            render_analytics(bundle, cdf)


if __name__ == "__main__":
    main()
