"""Robust SQLite persistence for MediPredict.

Incorporates best practices from PharmaPred and SmartPharm:
- Full transactional safety (ACID) with connection context manager
- Foreign keys enabled and checked
- Users table with role-based access control (Admin, Pharmacist, Inventory Manager)
- Medicines CRUD with SKU, Category, Reorder Levels, and Supplier Lead Time
- FEFO (First-Expire-First-Out) multi-batch tracking
- Expiry risk classification (Expired, Critical, Warning, Safe)
- Transactional sales logging with auto-sync to CSV
- Flexible CSV import with intelligent column aliases (SmartPharm pattern)
- Stock adjustments with audit trail
"""

from __future__ import annotations

import hashlib
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Generator

import pandas as pd

DB_PATH = Path(__file__).parent / "data" / "pharmacy.db"
SALES_CSV_PATH = Path(__file__).parent / "data" / "sales.csv"
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()


class _HybridRow:
    """Row wrapper supporting both index (row[0]) and column-name (row['col']) access plus dict(row)."""

    def __init__(self, cols: list[str], vals: tuple[Any, ...]) -> None:
        self._cols = cols
        self._vals = vals
        self._idx = {c: i for i, c in enumerate(cols)}

    def __getitem__(self, key: int | str) -> Any:
        if isinstance(key, int):
            return self._vals[key]
        return self._vals[self._idx[key]]

    def __iter__(self):
        return iter(self._vals)

    def __len__(self) -> int:
        return len(self._vals)

    def keys(self):
        return self._cols


class _PgCursorWrapper:
    def __init__(self, cur) -> None:
        self._cur = cur

    @property
    def description(self):
        return self._cur.description

    @property
    def rowcount(self) -> int:
        return self._cur.rowcount

    def _wrap(self, row):
        if row is None:
            return None
        cols = [d[0] for d in (self._cur.description or [])]
        return _HybridRow(cols, tuple(row))

    def fetchone(self):
        return self._wrap(self._cur.fetchone())

    def fetchall(self):
        cols = [d[0] for d in (self._cur.description or [])]
        return [_HybridRow(cols, tuple(r)) for r in self._cur.fetchall()]


class _PgConnWrapper:
    """Minimal PostgreSQL (psycopg) adapter matching SQLite's '?' placeholder & executescript interface."""

    def __init__(self, raw_conn) -> None:
        self._conn = raw_conn

    @staticmethod
    def _to_pg_sql(sql: str) -> str:
        return sql.replace("?", "%s")

    def execute(self, sql: str, params: tuple | list = ()) -> _PgCursorWrapper:
        cur = self._conn.execute(self._to_pg_sql(sql), params)
        return _PgCursorWrapper(cur)

    def executemany(self, sql: str, seq) -> None:
        with self._conn.cursor() as cur:
            cur.executemany(self._to_pg_sql(sql), seq)

    def executescript(self, script: str) -> None:
        pg_script = (
            script.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "SERIAL PRIMARY KEY")
            .replace("REAL", "DOUBLE PRECISION")
        )
        for stmt in pg_script.split(";"):
            s = stmt.strip()
            if s:
                self._conn.execute(s)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


def _read_df(query: str, conn, params: tuple | list = ()) -> pd.DataFrame:
    cur = conn.execute(query, params)
    rows = cur.fetchall()
    cols = [d[0] for d in (cur.description or [])]
    if not rows:
        return pd.DataFrame(columns=cols)
    return pd.DataFrame([tuple(r) for r in rows], columns=cols)


def hash_password(password: str) -> str:
    """Hash password using SHA-256 with salt."""
    salt = "medipredict_secure_salt_2026"
    return hashlib.sha256((password + salt).encode("utf-8")).hexdigest()


_pg_local = threading.local()


def _get_pg_conn(db_url: str):
    import psycopg

    raw = getattr(_pg_local, "conn", None)
    last_used = getattr(_pg_local, "last_used", 0.0)
    if raw is not None and not raw.closed:
        # Only ping if idle > 45s to avoid 2 extra WAN round-trips per request
        if time.monotonic() - last_used < 45.0:
            _pg_local.last_used = time.monotonic()
            return raw
        try:
            raw.execute("SELECT 1")
            raw.rollback()
            _pg_local.last_used = time.monotonic()
            return raw
        except Exception:
            try:
                raw.close()
            except Exception:
                pass
    raw = psycopg.connect(db_url)
    _pg_local.conn = raw
    _pg_local.last_used = time.monotonic()
    return raw


@contextmanager
def get_db(db_path: Path = DB_PATH) -> Generator[Any, None, None]:
    """Yield a PostgreSQL (Neon) connection if DATABASE_URL is set, else local SQLite."""
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if db_url:
        raw = _get_pg_conn(db_url)
        conn = _PgConnWrapper(raw)
        try:
            yield conn
            conn.commit()
        except Exception:
            try:
                conn.rollback()
            except Exception:
                pass
            raise
        return

    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def classify_expiry(expiry_date_str: str, ref_date: date | None = None) -> tuple[str, int]:
    """Return (status, days_left)."""
    today = ref_date or date.today()
    try:
        exp = datetime.strptime(expiry_date_str, "%Y-%m-%d").date()
    except Exception:
        return "Unknown", 999
    days_left = (exp - today).days
    if days_left < 0:
        return "Expired", days_left
    if days_left <= 30:
        return "Critical", days_left
    if days_left <= 90:
        return "Warning", days_left
    return "Safe", days_left


def init_db(db_path: Path = DB_PATH) -> None:
    """Initialize relational schema and seed default data if database is fresh."""
    with get_db(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('admin', 'pharmacist', 'inventory_manager')),
                email TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS medicines (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sku TEXT UNIQUE NOT NULL,
                name TEXT UNIQUE NOT NULL,
                category TEXT NOT NULL DEFAULT 'General',
                unit_price REAL NOT NULL CHECK(unit_price >= 0),
                cost_price REAL NOT NULL DEFAULT 0.0 CHECK(cost_price >= 0),
                reorder_level INTEGER NOT NULL DEFAULT 20 CHECK(reorder_level >= 0),
                lead_time_days INTEGER NOT NULL DEFAULT 3 CHECK(lead_time_days >= 0),
                supplier TEXT NOT NULL DEFAULT 'Standard Wholesaler',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS batches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
                batch_no TEXT NOT NULL,
                quantity INTEGER NOT NULL CHECK(quantity >= 0),
                expiry_date TEXT NOT NULL,
                received_date TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(medicine_id, batch_no)
            );

            CREATE TABLE IF NOT EXISTS sales (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sale_date TEXT NOT NULL,
                medicine_id INTEGER NOT NULL REFERENCES medicines(id),
                quantity INTEGER NOT NULL CHECK(quantity > 0),
                unit_price REAL NOT NULL CHECK(unit_price >= 0),
                total_amount REAL NOT NULL CHECK(total_amount >= 0),
                dispensed_by TEXT DEFAULT 'Pharmacist',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS inventory_adjustments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_id INTEGER REFERENCES batches(id),
                medicine_id INTEGER NOT NULL REFERENCES medicines(id),
                quantity_change INTEGER NOT NULL,
                reason TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                author TEXT NOT NULL,
                content TEXT NOT NULL,
                tag TEXT NOT NULL DEFAULT 'General',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS invoices (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                invoice_no TEXT UNIQUE NOT NULL,
                invoice_date TEXT NOT NULL,
                customer_ref TEXT NOT NULL DEFAULT 'Walk-in Customer',
                medicine TEXT NOT NULL,
                quantity INTEGER NOT NULL CHECK(quantity > 0),
                unit_price REAL NOT NULL CHECK(unit_price >= 0),
                tax_pct REAL NOT NULL DEFAULT 5.0,
                subtotal REAL NOT NULL,
                tax_amount REAL NOT NULL,
                total_amount REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'Paid' CHECK(status IN ('Paid', 'Pending')),
                issued_by TEXT NOT NULL DEFAULT 'Pharmacist',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_batches_med_exp ON batches(medicine_id, expiry_date);
            CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date);
            """
        )

        # Seed initial RBAC Users if empty
        user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if user_count == 0:
            demo_users = [
                ("admin", "Dr. Sarah Mitchell", hash_password("admin123"), "admin", "sarah.admin@medipredict.health"),
                ("pharmacist", "Alex Chen, PharmD", hash_password("pharma123"), "pharmacist", "alex.chen@medipredict.health"),
                ("inventory", "Marcus Vance", hash_password("stock123"), "inventory_manager", "marcus.v@medipredict.health"),
            ]
            conn.executemany(
                "INSERT INTO users (username, full_name, password_hash, role, email) VALUES (?, ?, ?, ?, ?)",
                demo_users,
            )

        # Seed initial medicines if empty (realistic Indian pharmacy INR pricing)
        count = conn.execute("SELECT COUNT(*) FROM medicines").fetchone()[0]
        if count == 0:
            initial_meds = [
                ("SKU-PCM-01", "Paracetamol", "Analgesic / Antipyretic", 35.0, 20.0, 25, 2, "Cipla Ltd"),
                ("SKU-CSY-02", "Cough Syrup", "Respiratory / Antitussive", 115.0, 72.0, 15, 4, "Sun Pharma"),
                ("SKU-ANT-03", "Antacid", "Gastrointestinal", 45.0, 26.0, 20, 3, "Abbott Healthcare"),
                ("SKU-ABX-04", "Antibiotic", "Antibacterial", 165.0, 105.0, 15, 5, "Torrent Pharma"),
                ("SKU-VTC-05", "Vitamin C", "Supplement / Immunity", 55.0, 32.0, 20, 3, "Pfizer India"),
            ]
            conn.executemany(
                """
                INSERT INTO medicines (sku, name, category, unit_price, cost_price, reorder_level, lead_time_days, supplier)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT DO NOTHING
                """,
                initial_meds,
            )

            # Seed realistic batches
            today = date.today()
            seed_batches = [
                ("SKU-PCM-01", "PCM-2601", 180, (today + timedelta(days=180)).isoformat()),
                ("SKU-PCM-01", "PCM-2511", 45, (today + timedelta(days=24)).isoformat()),
                ("SKU-CSY-02", "CSY-2602", 95, (today + timedelta(days=150)).isoformat()),
                ("SKU-CSY-02", "CSY-2509", 25, (today + timedelta(days=52)).isoformat()),
                ("SKU-ANT-03", "ANT-2601", 160, (today + timedelta(days=210)).isoformat()),
                ("SKU-ANT-03", "ANT-2504", 15, (today - timedelta(days=5)).isoformat()),
                ("SKU-ABX-04", "ABX-2603", 70, (today + timedelta(days=120)).isoformat()),
                ("SKU-ABX-04", "ABX-2510", 20, (today + timedelta(days=18)).isoformat()),
                ("SKU-VTC-05", "VTC-2601", 140, (today + timedelta(days=240)).isoformat()),
                ("SKU-VTC-05", "VTC-2512", 40, (today + timedelta(days=65)).isoformat()),
            ]
            now_iso = today.isoformat()
            for sku, bno, qty, exp in seed_batches:
                med_id = conn.execute("SELECT id FROM medicines WHERE sku = ?", (sku,)).fetchone()[0]
                conn.execute(
                    """
                    INSERT INTO batches (medicine_id, batch_no, quantity, expiry_date, received_date)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT DO NOTHING
                    """,
                    (med_id, bno, qty, exp, now_iso),
                )


def authenticate_user(username: str, password: str, db_path: Path = DB_PATH) -> dict | None:
    """Validate user credentials against SQLite users table."""
    p_hash = hash_password(password)
    with get_db(db_path) as conn:
        row = conn.execute(
            "SELECT id, username, full_name, role, email FROM users WHERE username = ? AND password_hash = ?",
            (username.strip(), p_hash),
        ).fetchone()
        if row:
            return dict(row)
    return None


def list_users(db_path: Path = DB_PATH) -> list[dict]:
    """Return all registered staff accounts (excluding password hashes)."""
    with get_db(db_path) as conn:
        rows = conn.execute(
            "SELECT id, username, full_name, role, email, created_at FROM users ORDER BY id ASC"
        ).fetchall()
        return [dict(r) for r in rows]


def create_user(
    username: str,
    full_name: str,
    password: str,
    role: str,
    email: str,
    db_path: Path = DB_PATH,
) -> tuple[bool, str]:
    """Create a new RBAC user account."""
    if role not in ("admin", "pharmacist", "inventory_manager"):
        return False, "Invalid role. Must be admin, pharmacist, or inventory_manager."
    if len(password) < 6:
        return False, "Password must be at least 6 characters."
    try:
        with get_db(db_path) as conn:
            conn.execute(
                "INSERT INTO users (username, full_name, password_hash, role, email) VALUES (?, ?, ?, ?, ?)",
                (username.strip(), full_name.strip(), hash_password(password), role, email.strip()),
            )
        return True, f"Created user '{username.strip()}' with role '{role}'."
    except sqlite3.IntegrityError:
        return False, f"Username '{username.strip()}' already exists."


def delete_user(user_id: int, db_path: Path = DB_PATH) -> tuple[bool, str]:
    """Delete a user by ID."""
    with get_db(db_path) as conn:
        cur = conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        if cur.rowcount == 0:
            return False, "User not found."
        return True, "User removed."


def list_notes(db_path: Path = DB_PATH) -> list[dict]:
    """Return recent quick notes and shift comments."""
    with get_db(db_path) as conn:
        rows = conn.execute(
            "SELECT id, author, content, tag, created_at FROM notes ORDER BY id DESC LIMIT 50"
        ).fetchall()
        return [dict(r) for r in rows]


def add_note(author: str, content: str, tag: str = "General", db_path: Path = DB_PATH) -> int:
    """Save a quick note or shift comment."""
    with get_db(db_path) as conn:
        cur = conn.execute(
            "INSERT INTO notes (author, content, tag) VALUES (?, ?, ?) RETURNING id",
            (author.strip(), content.strip(), tag.strip() or "General"),
        )
        return int(cur.fetchone()[0])


def delete_note(note_id: int, db_path: Path = DB_PATH) -> bool:
    """Delete a quick note by ID."""
    with get_db(db_path) as conn:
        cur = conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))
        return cur.rowcount > 0


def list_invoices(db_path: Path = DB_PATH) -> list[dict]:
    """Return recent pharmacy invoices."""
    with get_db(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM invoices ORDER BY id DESC LIMIT 100"
        ).fetchall()
        return [dict(r) for r in rows]


def create_manual_invoice(
    invoice_date: str,
    customer_ref: str,
    medicine: str,
    quantity: int,
    unit_price: float,
    tax_pct: float,
    status_val: str,
    issued_by: str,
    db_path: Path = DB_PATH,
) -> dict:
    """Create a manual pharmacy invoice record."""
    subtotal = round(quantity * unit_price, 2)
    tax_amount = round(subtotal * (tax_pct / 100.0), 2)
    total_amount = round(subtotal + tax_amount, 2)
    inv_no = f"INV-{invoice_date.replace('-', '')}-{int(datetime.now().timestamp() * 1000) % 100000:05d}"
    with get_db(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO invoices (
                invoice_no, invoice_date, customer_ref, medicine, quantity,
                unit_price, tax_pct, subtotal, tax_amount, total_amount, status, issued_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            RETURNING *
            """,
            (inv_no, invoice_date, customer_ref.strip() or "Walk-in Customer", medicine.strip(), quantity, unit_price, tax_pct, subtotal, tax_amount, total_amount, status_val, issued_by),
        )
        return dict(cur.fetchone())


def toggle_invoice_status(invoice_id: int, new_status: str, db_path: Path = DB_PATH) -> bool:
    """Update invoice payment status (Paid / Pending)."""
    if new_status not in ("Paid", "Pending"):
        return False
    with get_db(db_path) as conn:
        cur = conn.execute("UPDATE invoices SET status = ? WHERE id = ?", (new_status, invoice_id))
        return cur.rowcount > 0


def get_medicines_df(db_path: Path = DB_PATH) -> pd.DataFrame:
    """Return all medicines with their current total and usable stock."""
    with get_db(db_path) as conn:
        query = """
            SELECT
                m.id,
                m.sku,
                m.name,
                m.category,
                m.unit_price,
                m.cost_price,
                m.reorder_level,
                m.lead_time_days,
                m.supplier,
                COALESCE(SUM(b.quantity), 0) AS total_stock,
                COALESCE(SUM(CASE WHEN b.expiry_date >= ? THEN b.quantity ELSE 0 END), 0) AS usable_stock
            FROM medicines m
            LEFT JOIN batches b ON m.id = b.medicine_id AND b.quantity > 0
            GROUP BY m.id
            ORDER BY m.name ASC;
        """
        return _read_df(query, conn, (date.today().isoformat(),))


def get_batches_df(db_path: Path = DB_PATH) -> pd.DataFrame:
    """Return all active batches enriched with expiry status and days remaining."""
    with get_db(db_path) as conn:
        query = """
            SELECT
                b.id AS batch_id,
                m.name AS medicine,
                m.sku,
                b.batch_no,
                b.quantity,
                b.expiry_date,
                b.received_date,
                m.unit_price,
                m.cost_price
            FROM batches b
            JOIN medicines m ON b.medicine_id = m.id
            WHERE b.quantity > 0
            ORDER BY b.expiry_date ASC;
        """
        df = _read_df(query, conn)

    if df.empty:
        return pd.DataFrame(
            columns=["batch_id", "medicine", "sku", "batch_no", "quantity", "expiry_date", "received_date", "status", "days_left", "unit_price", "cost_price"]
        )

    classified = df["expiry_date"].map(classify_expiry)
    df["status"] = [c[0] for c in classified]
    df["days_left"] = [c[1] for c in classified]
    return df


def add_or_update_medicine(
    sku: str,
    name: str,
    category: str,
    unit_price: float,
    cost_price: float,
    reorder_level: int,
    lead_time_days: int,
    supplier: str,
    db_path: Path = DB_PATH,
) -> int:
    """Add a new medicine or update existing by name or SKU without violating UNIQUE(name)."""
    clean_name = name.strip()
    clean_sku = sku.strip()
    with get_db(db_path) as conn:
        existing = conn.execute(
            "SELECT id FROM medicines WHERE LOWER(name) = LOWER(?) OR sku = ? LIMIT 1",
            (clean_name, clean_sku),
        ).fetchone()
        if existing:
            med_id = int(existing[0])
            conn.execute(
                """
                UPDATE medicines
                SET name = ?, category = ?, unit_price = ?, cost_price = ?,
                    reorder_level = ?, lead_time_days = ?, supplier = ?
                WHERE id = ?
                """,
                (
                    clean_name,
                    category.strip(),
                    float(unit_price),
                    float(cost_price),
                    int(reorder_level),
                    int(lead_time_days),
                    supplier.strip(),
                    med_id,
                ),
            )
            return med_id

        cur = conn.execute(
            """
            INSERT INTO medicines (sku, name, category, unit_price, cost_price, reorder_level, lead_time_days, supplier)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            RETURNING id;
            """,
            (
                clean_sku,
                clean_name,
                category.strip(),
                float(unit_price),
                float(cost_price),
                int(reorder_level),
                int(lead_time_days),
                supplier.strip(),
            ),
        )
        return int(cur.fetchone()[0])


def add_batch(
    medicine_name: str,
    batch_no: str,
    quantity: int,
    expiry_date: str,
    received_date: str | None = None,
    db_path: Path = DB_PATH,
) -> None:
    """Add a batch for a medicine. If batch exists, increments quantity."""
    recv = received_date or date.today().isoformat()
    with get_db(db_path) as conn:
        med = conn.execute("SELECT id FROM medicines WHERE name = ?", (medicine_name.strip(),)).fetchone()
        if not med:
            sku = f"SKU-{medicine_name[:3].upper()}-{abs(hash(medicine_name)) % 1000:03d}"
            cur = conn.execute(
                "INSERT INTO medicines (sku, name, category, unit_price, cost_price) VALUES (?, ?, 'General', 35.0, 20.0) RETURNING id",
                (sku, medicine_name.strip()),
            )
            med_id = int(cur.fetchone()[0])
        else:
            med_id = med[0]

        conn.execute(
            """
            INSERT INTO batches (medicine_id, batch_no, quantity, expiry_date, received_date)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(medicine_id, batch_no) DO UPDATE SET
                quantity = batches.quantity + excluded.quantity,
                expiry_date = excluded.expiry_date
            """,
            (med_id, batch_no.strip(), int(quantity), expiry_date, recv),
        )


def remove_batch_quantity(
    batch_id: int,
    quantity: int,
    reason: str = "Manual Removal",
    db_path: Path = DB_PATH,
) -> tuple[bool, str]:
    """Deduct quantity from a batch without creating a dispensing/sale or invoice record."""
    if quantity <= 0:
        return False, "Quantity to remove must be greater than 0."
    with get_db(db_path) as conn:
        row = conn.execute(
            """
            SELECT b.id, b.medicine_id, b.batch_no, b.quantity, m.name
            FROM batches b
            JOIN medicines m ON b.medicine_id = m.id
            WHERE b.id = ?
            """,
            (int(batch_id),),
        ).fetchone()
        if not row:
            return False, f"Batch #{batch_id} not found."

        current_qty = int(row["quantity"])
        if quantity > current_qty:
            return False, f"Cannot remove {quantity} units; Batch {row['batch_no']} only has {current_qty} units."

        new_qty = current_qty - int(quantity)
        conn.execute("UPDATE batches SET quantity = ? WHERE id = ?", (new_qty, int(batch_id)))
        conn.execute(
            "INSERT INTO inventory_adjustments (batch_id, medicine_id, quantity_change, reason) VALUES (?, ?, ?, ?)",
            (int(batch_id), int(row["medicine_id"]), -int(quantity), reason.strip() or "Manual Removal"),
        )
        return (
            True,
            f"Removed {quantity} units from {row['name']} (Batch {row['batch_no']}) without dispensing. Remaining: {new_qty} units.",
        )


def remove_medicine_product(
    medicine_id: int,
    db_path: Path = DB_PATH,
) -> tuple[bool, str]:
    """Remove an input product (and its batches) without dispensing, preserving sales integrity if needed."""
    with get_db(db_path) as conn:
        med = conn.execute("SELECT id, name FROM medicines WHERE id = ?", (int(medicine_id),)).fetchone()
        if not med:
            return False, f"Product #{medicine_id} not found."

        med_name = med["name"]
        sales_count = int(conn.execute("SELECT COUNT(*) FROM sales WHERE medicine_id = ?", (int(medicine_id),)).fetchone()[0])

        if sales_count == 0:
            conn.execute("DELETE FROM inventory_adjustments WHERE medicine_id = ?", (int(medicine_id),))
            conn.execute("DELETE FROM batches WHERE medicine_id = ?", (int(medicine_id),))
            conn.execute("DELETE FROM medicines WHERE id = ?", (int(medicine_id),))
            return True, f"Removed product '{med_name}' and all its batches from inventory."

        active_batches = conn.execute(
            "SELECT id, quantity FROM batches WHERE medicine_id = ? AND quantity > 0",
            (int(medicine_id),),
        ).fetchall()
        for b in active_batches:
            conn.execute(
                "INSERT INTO inventory_adjustments (batch_id, medicine_id, quantity_change, reason) VALUES (?, ?, ?, ?)",
                (int(b["id"]), int(medicine_id), -int(b["quantity"]), "Product Stock Cleared"),
            )
        conn.execute("UPDATE batches SET quantity = 0 WHERE medicine_id = ?", (int(medicine_id),))
        return (
            True,
            f"Cleared all active stock for '{med_name}' (product retained for {sales_count} historical dispensing logs).",
        )


def reset_dataset_catalog(db_path: Path = DB_PATH) -> None:
    """Erase all prior medicines, batches, sales, adjustments, and invoices when importing a fresh dataset."""
    with get_db(db_path) as conn:
        conn.execute("DELETE FROM inventory_adjustments")
        conn.execute("DELETE FROM batches")
        conn.execute("DELETE FROM sales")
        conn.execute("DELETE FROM invoices")
        conn.execute("DELETE FROM medicines")


def record_fefo_sale(
    sale_date: str,
    medicine_name: str,
    quantity: int,
    dispensed_by: str = "Pharmacist",
    db_path: Path = DB_PATH,
    sales_csv: Path = SALES_CSV_PATH,
) -> tuple[bool, str]:
    """Sell medicines using FEFO (First-Expire-First-Out)."""
    if quantity <= 0:
        return False, "Quantity sold must be greater than zero."

    with get_db(db_path) as conn:
        med = conn.execute("SELECT id, unit_price FROM medicines WHERE name = ?", (medicine_name,)).fetchone()
        if not med:
            return False, f"Medicine '{medicine_name}' not found."

        med_id = int(med["id"])
        unit_price = float(med["unit_price"])

        batches = conn.execute(
            """
            SELECT id, batch_no, quantity, expiry_date
            FROM batches
            WHERE medicine_id = ? AND quantity > 0 AND expiry_date >= ?
            ORDER BY expiry_date ASC
            """,
            (med_id, sale_date),
        ).fetchall()

        total_usable = sum(int(b["quantity"]) for b in batches)
        if total_usable < quantity:
            return False, f"Insufficient non-expired stock for {medicine_name} (Usable: {total_usable}, Requested: {quantity})."

        remaining = quantity
        deducted_batches: list[str] = []
        for b in batches:
            if remaining <= 0:
                break
            b_id = int(b["id"])
            b_qty = int(b["quantity"])
            take = min(b_qty, remaining)
            conn.execute("UPDATE batches SET quantity = quantity - ? WHERE id = ?", (take, b_id))
            deducted_batches.append(f"{b['batch_no']} (-{take})")
            remaining -= take

        total_amount = round(quantity * unit_price, 2)
        conn.execute(
            """
            INSERT INTO sales (sale_date, medicine_id, quantity, unit_price, total_amount, dispensed_by)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (sale_date, med_id, quantity, unit_price, total_amount, dispensed_by),
        )

        # Auto-create a pharmacy invoice for this FEFO dispense
        tax_pct = 5.0
        tax_amt = round(total_amount * (tax_pct / 100.0), 2)
        grand_total = round(total_amount + tax_amt, 2)
        inv_no = f"INV-{sale_date.replace('-', '')}-{int(datetime.now().timestamp() * 1000) % 100000:05d}"
        conn.execute(
            """
            INSERT INTO invoices (
                invoice_no, invoice_date, customer_ref, medicine, quantity,
                unit_price, tax_pct, subtotal, tax_amount, total_amount, status, issued_by
            ) VALUES (?, ?, 'Counter Dispense', ?, ?, ?, ?, ?, ?, ?, 'Paid', ?)
            """,
            (inv_no, sale_date, medicine_name, quantity, unit_price, tax_pct, total_amount, tax_amt, grand_total, dispensed_by),
        )

    try:
        new_row = pd.DataFrame([{"date": sale_date, "medicine": medicine_name, "quantity_sold": int(quantity)}])
        if sales_csv.exists():
            new_row.to_csv(sales_csv, mode="a", header=False, index=False)
        else:
            sales_csv.parent.mkdir(parents=True, exist_ok=True)
            new_row.to_csv(sales_csv, index=False)
    except Exception:
        pass

    return True, f"Sale recorded: {quantity} units of {medicine_name} (₹{total_amount:,.2f}). Deducted: {', '.join(deducted_batches)}"


def get_sales_history_df(limit: int = 100, db_path: Path = DB_PATH) -> pd.DataFrame:
    """Return recent sales transactions."""
    with get_db(db_path) as conn:
        query = f"""
            SELECT
                s.id AS sale_id,
                s.sale_date,
                m.name AS medicine,
                m.category,
                s.quantity,
                s.unit_price,
                s.total_amount,
                s.dispensed_by,
                s.created_at
            FROM sales s
            JOIN medicines m ON s.medicine_id = m.id
            ORDER BY s.id DESC
            LIMIT {limit};
        """
        return _read_df(query, conn)


def get_inventory_risk_summary(
    avg_demand_map: dict[str, float] | None = None,
    db_path: Path = DB_PATH,
    batches_df: pd.DataFrame | None = None,
) -> pd.DataFrame:
    """Produce comprehensive multi-dimension inventory intelligence."""
    meds = get_medicines_df(db_path)
    batches = batches_df if batches_df is not None else get_batches_df(db_path)
    avg_map = avg_demand_map or {}

    rows: list[dict[str, object]] = []
    for m in meds.itertuples(index=False):
        b_sub = batches[batches["medicine"] == m.name] if not batches.empty else pd.DataFrame()

        critical_qty = int(b_sub[b_sub["status"] == "Critical"]["quantity"].sum()) if not b_sub.empty else 0
        warning_qty = int(b_sub[b_sub["status"] == "Warning"]["quantity"].sum()) if not b_sub.empty else 0
        expired_qty = int(b_sub[b_sub["status"] == "Expired"]["quantity"].sum()) if not b_sub.empty else 0

        usable_stock = int(m.usable_stock)
        daily_velocity = max(float(avg_map.get(m.name, 20.0)), 0.5)
        days_of_cover = round(usable_stock / daily_velocity, 1)

        lead_days = int(m.lead_time_days)
        reorder_threshold = int(m.reorder_level)

        if usable_stock == 0 or days_of_cover <= lead_days or usable_stock < (reorder_threshold * 0.5):
            risk_level = "High"
        elif days_of_cover <= (lead_days + 5) or usable_stock <= reorder_threshold:
            risk_level = "Medium"
        else:
            risk_level = "Low"

        reorder_flag = "REORDER" if (usable_stock <= reorder_threshold or risk_level in ["High", "Medium"]) else "OK"
        financial_risk = round((critical_qty + expired_qty) * float(m.cost_price or m.unit_price), 2)
        inventory_value = round(usable_stock * float(m.cost_price or m.unit_price), 2)

        rows.append(
            {
                "id": m.id,
                "sku": m.sku,
                "Medicine": m.name,
                "Category": m.category,
                "Usable Stock": usable_stock,
                "Reorder Level": reorder_threshold,
                "Lead Time (d)": lead_days,
                "Daily Velocity": round(daily_velocity, 1),
                "Days of Cover": days_of_cover,
                "Stock-Out Risk": risk_level,
                "Status": reorder_flag,
                "Critical (<=30d)": critical_qty,
                "Warning (<=90d)": warning_qty,
                "Expired": expired_qty,
                "Stock Value (₹)": inventory_value,
                "Value at Risk (₹)": financial_risk,
                "Supplier": m.supplier,
                "Unit Price (₹)": float(m.unit_price),
            }
        )
    return pd.DataFrame(rows)


def parse_imported_csv(df: pd.DataFrame) -> tuple[pd.DataFrame, str]:
    """SmartPharm-style flexible CSV column normalizer."""
    out = df.copy()
    out.columns = [str(c).strip().lower().replace(" ", "_").replace("-", "_") for c in out.columns]
    aliases = {
        "date": "date",
        "datum": "date",
        "sale_date": "date",
        "transaction_date": "date",
        "dates": "date",
        "product_name": "medicine",
        "drug_name": "medicine",
        "medicine_name": "medicine",
        "item": "medicine",
        "qty": "quantity_sold",
        "quantity": "quantity_sold",
        "quantity_dispensed": "quantity_sold",
        "sold_quantity": "quantity_sold",
        "rate": "unit_price",
        "mrp": "unit_price",
        "price": "unit_price",
    }
    renamed = out.rename(columns={c: aliases.get(c, c) for c in out.columns})

    if {"date", "medicine", "quantity_sold"}.issubset(renamed.columns):
        clean = renamed[["date", "medicine", "quantity_sold"]].dropna().copy()
        clean["date"] = pd.to_datetime(clean["date"], errors="coerce")
        clean["quantity_sold"] = pd.to_numeric(clean["quantity_sold"], errors="coerce")
        clean = clean.dropna()
        clean["quantity_sold"] = clean["quantity_sold"].astype(float).round().astype(int)
        clean = clean[clean["quantity_sold"] >= 0]
        clean["date"] = clean["date"].dt.strftime("%Y-%m-%d")
        return clean, "sales"

    # Support wide-format pharmacy datasets (e.g. Kaggle salesdaily.csv: datum, M01AB, M01AE, ...)
    if "date" in renamed.columns:
        non_date_cols = [c for c in renamed.columns if c != "date" and c not in {"year", "month", "hour", "weekday_name"}]
        numeric_med_cols = [c for c in non_date_cols if pd.to_numeric(renamed[c], errors="coerce").notna().sum() > len(renamed) * 0.5]
        if numeric_med_cols:
            melted = renamed[["date"] + numeric_med_cols].melt(
                id_vars=["date"], var_name="medicine", value_name="quantity_sold"
            )
            melted["date"] = pd.to_datetime(melted["date"], errors="coerce")
            melted["quantity_sold"] = pd.to_numeric(melted["quantity_sold"], errors="coerce")
            melted = melted.dropna()
            melted["quantity_sold"] = melted["quantity_sold"].clip(lower=0).round().astype(int)
            melted["medicine"] = melted["medicine"].astype(str).str.upper()
            melted["date"] = melted["date"].dt.strftime("%Y-%m-%d")
            return melted, "sales"

    return renamed, "unknown"
