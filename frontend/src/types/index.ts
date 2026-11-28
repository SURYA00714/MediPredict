export type UserRole = 'admin' | 'pharmacist' | 'inventory_manager';

export interface User {
  id?: number;
  sub?: number;
  username: string;
  full_name: string;
  role: UserRole;
  email: string;
}

export interface InventoryKPIs {
  active_medicines: number;
  healthy_stock: number;
  reorder_alerts: number;
  inventory_value: number;
  value_at_risk: number;
  usable_units: number;
  expired_units: number;
  critical_batches: number;
}

export interface InventoryItem {
  id: number;
  sku: string;
  Medicine: string;
  Category: string;
  'Usable Stock': number;
  'Reorder Level': number;
  'Lead Time (d)': number;
  'Daily Velocity': number;
  'Days of Cover': number;
  'Stock-Out Risk': 'Low' | 'Medium' | 'High';
  Status: 'OK' | 'REORDER';
  'Critical (<=30d)': number;
  'Warning (<=90d)': number;
  Expired: number;
  'Stock Value ($)': number;
  'Value at Risk ($)': number;
  Supplier: string;
  'Unit Price ($)': number;
}

export interface VelocityPoint {
  date: string;
  medicine: string;
  quantity_sold: number;
}

export interface BatchItem {
  batch_id: number;
  medicine: string;
  sku: string;
  batch_no: string;
  quantity: number;
  expiry_date: string;
  received_date: string;
  status: 'Safe' | 'Warning' | 'Critical' | 'Expired' | 'Unknown';
  days_left: number;
  unit_price: number;
  cost_price: number;
}

export interface MedicineRecord {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit_price: number;
  cost_price: number;
  reorder_level: number;
  lead_time_days: number;
  supplier: string;
  total_stock: number;
  usable_stock: number;
}

export interface SaleRecord {
  sale_id: number;
  sale_date: string;
  medicine: string;
  category: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  dispensed_by: string;
  created_at: string;
}

export interface ForecastResponse {
  summary: {
    total_demand: number;
    daily_avg: number;
    lead_demand: number;
    safety_stock: number;
    suggested_order: number;
    expiry_capped: boolean;
    rmse: number;
    model_name: string;
  };
  schedule: Array<{
    date: string;
    season: string;
    is_holiday: number;
    predicted: number;
    lower: number;
    upper: number;
  }>;
  history: Array<{
    date: string;
    quantity_sold: number;
  }>;
}

export interface AnalyticsResponse {
  model_name: string;
  available_models?: string[];
  rmse: number;
  metrics: Array<{ Model: string; MAE: number; RMSE: number }>;
  medicines: string[];
  test_eval: Array<{
    date: string;
    medicine: string;
    quantity_sold: number;
    predicted: number;
  }>;
  seasonal: Array<{
    season: string;
    medicine: string;
    quantity_sold: number;
  }>;
  feature_importance: Array<{
    feature: string;
    importance: number;
  }>;
}

export interface InvoiceRecord {
  id: number;
  invoice_no: string;
  invoice_date: string;
  customer_ref: string;
  medicine: string;
  quantity: number;
  unit_price: number;
  tax_pct: number;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  status: 'Paid' | 'Pending';
  issued_by: string;
  created_at: string;
}
