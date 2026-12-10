"use client";

import { useDeferredValue, useMemo, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import {
  Search,
  ShoppingCart,
  Receipt,
  Shirt,
  PackagePlus,
  Minus,
  Plus,
  Trash2,
  X,
  PauseCircle,
  Clock,
} from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import {
  addHeldBill,
  getHeldBillsServerSnapshot,
  loadHeldBillsFromStorage,
  reconcileHeldBillItems,
  removeHeldBill,
  saveHeldBillsToStorage,
  subscribeHeldBills,
} from "@/lib/held-bills";
import { formatBaht } from "@/lib/format";
import {
  getActiveVariants,
  getCartItemKey,
  getEffectiveVariantPrice,
} from "@/lib/variants";
import type {
  CartItem,
  HeldBill,
  Product,
  ProductVariant,
  Sale,
  UserRole,
} from "@/types/database";

const CheckoutSheet = dynamic(() =>
  import("@/components/pos/CheckoutSheet").then((m) => m.CheckoutSheet)
);
const RecentSalesSheet = dynamic(() =>
  import("@/components/pos/RecentSalesSheet").then((m) => m.RecentSalesSheet)
);
const HeldBillsSheet = dynamic(() =>
  import("@/components/pos/HeldBillsSheet").then((m) => m.HeldBillsSheet)
);
const VariantPickerSheet = dynamic(() =>
  import("@/components/pos/VariantPickerSheet").then(
    (m) => m.VariantPickerSheet
  )
);

interface PosWorkspaceProps {
  products: Product[];
  todaySales: Sale[];
  promptpayId: string | null;
  promptpayName: string | null;
  bankQrUrl: string | null;
  role: UserRole;
}

export function PosWorkspace({
  products,
  todaySales,
  promptpayId,
  promptpayName,
  bankQrUrl,
  role,
}: PosWorkspaceProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showHeldBills, setShowHeldBills] = useState(false);
  const [pickingProduct, setPickingProduct] = useState<Product | null>(null);
  const [showHoldPrompt, setShowHoldPrompt] = useState(false);
  const [holdLabel, setHoldLabel] = useState("");
  const [holdWarnings, setHoldWarnings] = useState<string[]>([]);
  const [restoredDiscount, setRestoredDiscount] = useState(0);
  const [restoredNote, setRestoredNote] = useState("");

  const heldBills = useSyncExternalStore(
    subscribeHeldBills,
    loadHeldBillsFromStorage,
    getHeldBillsServerSnapshot
  );

  const filteredProducts = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, deferredQuery]);

  const cartMap = useMemo(() => {
    const map = new Map<string, CartItem>();
    cart.forEach((item) =>
      map.set(item.key ?? getCartItemKey(item.productId, item.variantId), item)
    );
    return map;
  }, [cart]);

  const productQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.qty);
    }
    return map;
  }, [cart]);

  const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = cart.reduce(
    (sum, item) => sum + item.qty * item.unitPrice,
    0
  );

  function addItemToCart(product: Product, variant: ProductVariant | null = null) {
    const maxStock = variant ? variant.stock_qty : product.stock_qty;
    if (maxStock <= 0) return;
    const key = getCartItemKey(product.id, variant?.id ?? null);
    const unitPrice = getEffectiveVariantPrice(product, variant);

    setCart((prev) => {
      const existing = prev.find(
        (i) => (i.key ?? getCartItemKey(i.productId, i.variantId)) === key
      );
      if (existing) {
        if (existing.qty >= maxStock) return prev;
        return prev.map((i) =>
          (i.key ?? getCartItemKey(i.productId, i.variantId)) === key
            ? { ...i, qty: i.qty + 1 }
            : i
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          variantId: variant?.id ?? null,
          variantLabel: variant?.label ?? null,
          name: product.name,
          unitPrice,
          qty: 1,
          maxStock,
          colorTag: product.color_tag,
        },
      ];
    });
  }

  function handleProductTap(product: Product) {
    if (product.stock_qty <= 0) return;
    const variants = getActiveVariants(product);
    if (variants.length > 0) {
      setPickingProduct(product);
      return;
    }
    addItemToCart(product, null);
  }

  function updateQty(itemKey: string, qty: number) {
    if (qty <= 0) {
      setCart((prev) =>
        prev.filter(
          (i) => (i.key ?? getCartItemKey(i.productId, i.variantId)) !== itemKey
        )
      );
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        (i.key ?? getCartItemKey(i.productId, i.variantId)) === itemKey
          ? { ...i, qty }
          : i
      )
    );
  }

  function updatePrice(itemKey: string, price: number) {
    setCart((prev) =>
      prev.map((i) =>
        (i.key ?? getCartItemKey(i.productId, i.variantId)) === itemKey
          ? { ...i, unitPrice: price }
          : i
      )
    );
  }

  function removeItem(itemKey: string) {
    setCart((prev) =>
      prev.filter(
        (i) => (i.key ?? getCartItemKey(i.productId, i.variantId)) !== itemKey
      )
    );
  }

  function handleConfirmHold(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    const next = addHeldBill(heldBills, {
      label: holdLabel,
      items: cart,
      discount: restoredDiscount,
      note: restoredNote,
    });
    saveHeldBillsToStorage(next);
    setCart([]);
    setHoldLabel("");
    setRestoredDiscount(0);
    setRestoredNote("");
    setShowHoldPrompt(false);
  }

  function handleRestoreHeldBill(bill: HeldBill) {
    const { restored, warnings } = reconcileHeldBillItems(bill.items, products);
    setCart(restored);
    setRestoredDiscount(bill.discount || 0);
    setRestoredNote(bill.note || "");
    setHoldWarnings(warnings);
    saveHeldBillsToStorage(removeHeldBill(heldBills, bill.id));
    setShowHeldBills(false);
  }

  function handleDeleteHeldBill(billId: string) {
    saveHeldBillsToStorage(removeHeldBill(heldBills, billId));
  }

  return (
    <div className="space-y-4 pb-16">
      <div className="animate-slide-up flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-[var(--color-foreground)]">
            ขายหน้าร้าน (POS)
          </h1>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            แตะที่รายการเสื้อผ้าเพื่อเพิ่มลงบิล
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHeldBills(true)}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-all duration-150 active:scale-95 ${
              heldBills.length > 0
                ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-slate-50"
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>บิลพัก ({heldBills.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-foreground)] transition-all duration-150 hover:bg-slate-50 active:scale-95"
          >
            <Receipt className="h-4 w-4 text-[var(--color-primary)]" />
            <span>บิลวันนี้ ({todaySales.length})</span>
          </button>
        </div>
      </div>

      {holdWarnings.length > 0 ? (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          <div className="space-y-0.5">
            {holdWarnings.map((msg) => (
              <p key={msg}>{msg}</p>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setHoldWarnings([])}
            aria-label="ปิดการแจ้งเตือน"
            className="cursor-pointer p-0.5 text-amber-700 hover:text-amber-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ค้นหาประเภทเสื้อผ้า เช่น เสื้อยืด, เสื้อคอปก..."
          className="min-h-11 w-full rounded-xl border border-[var(--color-border)] bg-white pl-10 pr-3 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
        />
      </div>

      {products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-white p-8 text-center">
          <PackagePlus className="mx-auto mb-2 h-8 w-8 text-slate-400" />
          <p className="text-sm font-medium text-[var(--color-foreground)]">
            ยังไม่มีรายการสินค้าในร้าน
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
            เพิ่มรายการเสื้อผ้าและจำนวนสต็อกได้ที่หน้าเช็คของ
          </p>
          <Link
            href="/inventory"
            className="mt-4 inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--color-primary)] px-4 text-sm font-medium text-white hover:bg-slate-800"
          >
            ไปหน้าเช็คของ / เพิ่มสินค้า
          </Link>
        </div>
      ) : filteredProducts.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">
          ไม่พบสินค้าที่ตรงกับคำค้นหา &ldquo;{query}&rdquo;
        </p>
      ) : (
        <div className="animate-slide-up grid grid-cols-2 gap-3 sm:grid-cols-3">
          {filteredProducts.map((product, index) => {
            const activeVariants = getActiveVariants(product);
            const hasVariants = activeVariants.length > 0;
            const inCart = hasVariants ? undefined : cartMap.get(product.id);
            const totalInCartQty = productQtyMap.get(product.id) ?? 0;
            const outOfStock = product.stock_qty <= 0;
            const lowStock =
              !outOfStock && product.stock_qty <= product.low_stock_threshold;

            return (
              <div
                key={product.id}
                className={`relative flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all duration-150 ${
                  totalInCartQty > 0
                    ? "border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/20"
                    : "border-[var(--color-border)] hover:border-slate-300"
                } ${outOfStock ? "opacity-55" : ""}`}
              >
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => handleProductTap(product)}
                  className={`relative flex flex-1 flex-col text-left ${
                    outOfStock
                      ? "cursor-not-allowed"
                      : "cursor-pointer active:scale-[0.98] active:bg-slate-50"
                  }`}
                >
                  {totalInCartQty > 0 ? (
                    <span
                      key={totalInCartQty}
                      className="animate-badge-pop tabular-nums absolute right-2 top-2 z-10 flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--color-primary)] px-1.5 text-xs font-bold text-white"
                    >
                      {totalInCartQty}
                    </span>
                  ) : null}
                  {hasVariants ? (
                    <span className="absolute left-2 top-2 z-10 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                      {activeVariants.length} ไซส์/สี
                    </span>
                  ) : null}

                  <div className="relative flex h-28 w-full items-center justify-center overflow-hidden bg-slate-100">
                    {product.image_url ? (
                      <Image
                        src={product.image_url}
                        alt={product.name}
                        fill
                        sizes="(max-width: 640px) 50vw, 33vw"
                        priority={index < 4}
                        className="object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: product.color_tag || "#334155" }}
                      >
                        <Shirt className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="flex w-full flex-1 flex-col justify-between p-3">
                    <p className="line-clamp-2 text-sm font-medium text-[var(--color-foreground)]">
                      {product.name}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="tabular-nums text-sm font-bold text-[var(--color-primary)]">
                        {formatBaht(Number(product.default_price))}
                      </span>
                      <span
                        className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                          outOfStock
                            ? "bg-red-50 text-[var(--color-destructive)]"
                            : lowStock
                              ? "bg-amber-50 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {outOfStock ? "หมด" : `เหลือ ${product.stock_qty}`}
                      </span>
                    </div>
                  </div>
                </button>

                {inCart ? (
                  <div className="animate-fade-in flex items-center justify-between border-t border-[var(--color-border)] bg-slate-50 px-2 py-1.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, inCart.qty - 1)}
                        aria-label={`ลดจำนวน ${product.name}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-border)] bg-white text-[var(--color-foreground)] transition-transform duration-150 hover:bg-slate-100 active:scale-95"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="tabular-nums w-6 text-center text-xs font-bold">
                        {inCart.qty}
                      </span>
                      <button
                        type="button"
                        disabled={inCart.qty >= product.stock_qty}
                        onClick={() => addItemToCart(product, null)}
                        aria-label={`เพิ่มจำนวน ${product.name}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-border)] bg-white text-[var(--color-foreground)] transition-transform duration-150 hover:bg-slate-100 active:scale-95 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(product.id)}
                      aria-label={`ลบ ${product.name} ออกจากบิล`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--color-destructive)] transition-transform duration-150 hover:bg-red-50 active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {totalCount > 0 ? (
        <div className="animate-pop-in fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-4xl items-center gap-2 px-4">
          <button
            type="button"
            onClick={() => {
              setCart([]);
              setRestoredDiscount(0);
              setRestoredNote("");
            }}
            aria-label="ล้างรายการที่เลือกทั้งหมด"
            className="flex h-13 w-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-red-200 bg-white text-[var(--color-destructive)] shadow-sm transition-all duration-150 hover:bg-red-50 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowHoldPrompt(true)}
            aria-label="พักบิลนี้ไว้ก่อน"
            className="flex h-13 shrink-0 cursor-pointer items-center gap-1 rounded-2xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-foreground)] shadow-sm transition-all duration-150 hover:bg-slate-50 active:scale-95"
          >
            <PauseCircle className="h-4 w-4 text-amber-600" />
            <span>พักบิล</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCheckout(true)}
            className="flex min-h-13 flex-1 cursor-pointer items-center justify-between rounded-2xl bg-[var(--color-accent)] px-4 text-white shadow-sm transition-all duration-150 hover:bg-emerald-700 active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingCart className="h-5 w-5" />
              <span className="tabular-nums text-sm font-semibold">
                {totalCount} รายการ
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="tabular-nums text-base font-bold">
                {formatBaht(totalAmount, true)}
              </span>
              <span className="rounded-lg bg-white/20 px-2.5 py-1 text-xs font-semibold">
                คิดเงิน
              </span>
            </div>
          </button>
        </div>
      ) : null}

      {showCheckout ? (
        <CheckoutSheet
          items={cart}
          initialDiscount={restoredDiscount}
          initialNote={restoredNote}
          promptpayId={promptpayId}
          promptpayName={promptpayName}
          bankQrUrl={bankQrUrl}
          onUpdateQty={updateQty}
          onUpdatePrice={updatePrice}
          onRemoveItem={removeItem}
          onClose={() => setShowCheckout(false)}
          onSuccess={() => {
            setCart([]);
            setRestoredDiscount(0);
            setRestoredNote("");
          }}
        />
      ) : null}

      {showHistory ? (
        <RecentSalesSheet
          sales={todaySales}
          role={role}
          onClose={() => setShowHistory(false)}
        />
      ) : null}

      {showHeldBills ? (
        <HeldBillsSheet
          bills={heldBills}
          onRestore={handleRestoreHeldBill}
          onDelete={handleDeleteHeldBill}
          onClose={() => setShowHeldBills(false)}
        />
      ) : null}

      {pickingProduct ? (
        <VariantPickerSheet
          product={pickingProduct}
          cartMap={cartMap}
          onAddVariant={(prod, variant) => addItemToCart(prod, variant)}
          onUpdateQty={updateQty}
          onClose={() => setPickingProduct(null)}
        />
      ) : null}

      {showHoldPrompt ? (
        <ModalSheet
          title="พักบิลนี้ไว้ก่อน"
          maxWidth="md"
          onClose={() => setShowHoldPrompt(false)}
        >
          <form onSubmit={handleConfirmHold} className="space-y-4">
            <p className="text-xs text-[var(--color-muted-foreground)]">
              พักรายการ {totalCount} ตัว ({formatBaht(totalAmount, true)}) เพื่อรับคิวถัดไปก่อน
            </p>
            <div>
              <label
                htmlFor="hold-bill-label"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                ชื่อจำบิล (ไม่บังคับ)
              </label>
              <input
                id="hold-bill-label"
                type="text"
                value={holdLabel}
                onChange={(e) => setHoldLabel(e.target.value)}
                placeholder="เช่น พี่เสื้อฟ้า, ลองชุดอยู่"
                autoFocus
                className="min-h-11 w-full rounded-xl border border-[var(--color-border)] bg-white px-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowHoldPrompt(false)}
                className="min-h-11 flex-1 cursor-pointer rounded-xl border border-[var(--color-border)] bg-white text-sm font-medium hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="min-h-11 flex-1 cursor-pointer rounded-xl bg-[var(--color-primary)] text-sm font-semibold text-white hover:bg-slate-800"
              >
                ยืนยันพักบิล
              </button>
            </div>
          </form>
        </ModalSheet>
      ) : null}
    </div>
  );
}
