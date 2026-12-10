import { getActiveVariants, getCartItemKey } from "@/lib/variants";
import type { CartItem, HeldBill, Product } from "@/types/database";

export const HELD_BILLS_STORAGE_KEY = "theprow_held_bills_v1";
export const MAX_HELD_BILLS = 10;

const EMPTY_BILLS: HeldBill[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedSnapshot: HeldBill[] = EMPTY_BILLS;

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function addHeldBill(
  bills: HeldBill[],
  next: Omit<HeldBill, "id" | "createdAt">,
  now = new Date()
): HeldBill[] {
  const id = `hold-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`;
  const entry: HeldBill = {
    id,
    label: next.label.trim(),
    items: next.items,
    discount: Math.max(next.discount || 0, 0),
    note: next.note.trim(),
    createdAt: now.toISOString(),
  };
  return [entry, ...bills].slice(0, MAX_HELD_BILLS);
}

export function removeHeldBill(bills: HeldBill[], id: string): HeldBill[] {
  return bills.filter((bill) => bill.id !== id);
}

export function reconcileHeldBillItems(
  items: CartItem[],
  liveProducts: Product[]
): { restored: CartItem[]; warnings: string[] } {
  const productMap = new Map<string, Product>();
  for (const p of liveProducts) {
    if (p.is_active) {
      productMap.set(p.id, p);
    }
  }

  const restored: CartItem[] = [];
  const warnings: string[] = [];

  for (const item of items) {
    const live = productMap.get(item.productId);
    if (!live) {
      warnings.push(`"${item.name}" สินค้าหมดหรือถูกปิดใช้งานแล้ว`);
      continue;
    }

    const activeVariants = getActiveVariants(live);
    if (item.variantId) {
      const liveVariant = activeVariants.find((v) => v.id === item.variantId);
      if (!liveVariant || liveVariant.stock_qty <= 0) {
        warnings.push(
          `"${live.name} (${item.variantLabel ?? "ตัวเลือก"})" สินค้าหมดหรือถูกปิดใช้งานแล้ว`
        );
        continue;
      }

      const clampedQty = Math.min(item.qty, liveVariant.stock_qty);
      if (clampedQty < item.qty) {
        warnings.push(
          `"${live.name} (${liveVariant.label})" ปรับจำนวนจาก ${item.qty} เหลือ ${clampedQty} ตัวตามสต็อกล่าสุด`
        );
      }

      restored.push({
        ...item,
        key: getCartItemKey(live.id, liveVariant.id),
        variantId: liveVariant.id,
        variantLabel: liveVariant.label,
        name: live.name,
        qty: clampedQty,
        maxStock: liveVariant.stock_qty,
        colorTag: live.color_tag,
      });
      continue;
    }

    if (live.stock_qty <= 0) {
      warnings.push(`"${item.name}" สินค้าหมดหรือถูกปิดใช้งานแล้ว`);
      continue;
    }

    const clampedQty = Math.min(item.qty, live.stock_qty);
    if (clampedQty < item.qty) {
      warnings.push(
        `"${live.name}" ปรับจำนวนจาก ${item.qty} เหลือ ${clampedQty} ตัวตามสต็อกล่าสุด`
      );
    }

    restored.push({
      ...item,
      key: getCartItemKey(live.id, null),
      name: live.name,
      qty: clampedQty,
      maxStock: live.stock_qty,
      colorTag: live.color_tag,
    });
  }

  return { restored, warnings };
}

export function loadHeldBillsFromStorage(): HeldBill[] {
  if (typeof window === "undefined") {
    return EMPTY_BILLS;
  }
  try {
    const raw = window.localStorage.getItem(HELD_BILLS_STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedSnapshot = EMPTY_BILLS;
      return cachedSnapshot;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedSnapshot = EMPTY_BILLS;
      return cachedSnapshot;
    }
    cachedSnapshot = parsed as HeldBill[];
    return cachedSnapshot;
  } catch {
    return EMPTY_BILLS;
  }
}

export function saveHeldBillsToStorage(bills: HeldBill[]): void {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(bills);
    window.localStorage.setItem(HELD_BILLS_STORAGE_KEY, raw);
    cachedRaw = raw;
    cachedSnapshot = bills;
    notifyListeners();
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeHeldBills(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => listeners.delete(listener);
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === HELD_BILLS_STORAGE_KEY) {
      cachedRaw = undefined;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getHeldBillsServerSnapshot(): HeldBill[] {
  return EMPTY_BILLS;
}
