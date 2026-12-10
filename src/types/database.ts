export type UserRole = "owner" | "staff";
export type PaymentMethod = "cash" | "transfer";
export type SalePaymentMethod = "cash" | "transfer" | "split";
export type SaleStatus = "completed" | "voided";
export type MovementType = "stock_in" | "sale" | "audit_adjust" | "void_return";
export type TransactionType = "income" | "expense";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface StoreSettings {
  id: number;
  store_name: string;
  promptpay_id: string | null;
  promptpay_name: string | null;
  bank_qr_url: string | null;
  updated_at: string;
}

export interface StoreIntegrations {
  id: number;
  line_channel_token: string | null;
  line_target_id: string | null;
  auto_line_summary_enabled?: boolean;
  last_auto_summary_at?: string | null;
  updated_at: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  label: string;
  stock_qty: number;
  low_stock_threshold: number;
  price_override: number | null;
  cost_override?: number | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  name: string;
  default_price: number;
  cost_price?: number;
  stock_qty: number;
  low_stock_threshold: number;
  image_url: string | null;
  color_tag: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  product_variants?: ProductVariant[];
}

export interface SaleItem {
  id: string;
  sale_id: string;
  product_id: string;
  variant_id?: string | null;
  variant_label?: string | null;
  product_name: string;
  qty: number;
  unit_price: number;
  unit_cost?: number;
  line_total: number;
}

export interface Sale {
  id: string;
  receipt_no: string;
  subtotal: number;
  discount: number;
  total: number;
  payment_method: SalePaymentMethod;
  cash_amount?: number | null;
  transfer_amount?: number | null;
  cash_received: number | null;
  change_amount: number | null;
  status: SaleStatus;
  note: string | null;
  sold_by: string;
  voided_by: string | null;
  voided_at: string | null;
  created_at: string;
  sale_items?: SaleItem[];
}

export interface StockMovement {
  id: string;
  product_id: string;
  variant_id?: string | null;
  variant_label?: string | null;
  type: MovementType;
  qty_change: number;
  qty_before: number;
  qty_after: number;
  note: string | null;
  receipt_path?: string | null;
  reference_sale_id: string | null;
  created_by: string;
  created_at: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  category: string;
  amount: number;
  payment_method: PaymentMethod;
  occurred_at: string;
  note: string | null;
  receipt_path?: string | null;
  reference_sale_id: string | null;
  reference_movement_id: string | null;
  is_auto: boolean;
  created_by: string;
  created_at: string;
}

export interface DailyClosing {
  id: string;
  closing_date: string;
  opening_cash: number;
  cash_sales: number;
  transfer_sales: number;
  cash_expenses: number;
  expected_cash: number;
  actual_cash: number;
  cash_diff: number;
  note: string | null;
  line_sent: boolean;
  closed_by: string;
  created_at: string;
}

export interface CartItem {
  key?: string;
  productId: string;
  variantId?: string | null;
  variantLabel?: string | null;
  name: string;
  unitPrice: number;
  qty: number;
  maxStock: number;
  colorTag: string;
}

export type AuditAction =
  | "sale_price_override"
  | "sale_discount"
  | "sale_void"
  | "stock_in"
  | "stock_audit"
  | "product_update"
  | "product_delete"
  | "account_create"
  | "account_toggle"
  | "account_password_reset";

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  action: AuditAction;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface HeldBill {
  id: string;
  label: string;
  items: CartItem[];
  discount: number;
  note: string;
  createdAt: string;
}
