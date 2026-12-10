"use client";

import { useDeferredValue, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  Plus,
  Search,
  ArrowDownToLine,
  ClipboardCheck,
  History,
  Pencil,
  AlertTriangle,
  Shirt,
} from "lucide-react";
import { formatBaht } from "@/lib/format";
import {
  calculateInventoryValuation,
  getDeadStockIds,
} from "@/lib/inventory-metrics";
import { getActiveVariants } from "@/lib/variants";
import type { Product, StockMovement, UserRole } from "@/types/database";

const ProductFormModal = dynamic(() =>
  import("@/components/inventory/ProductFormModal").then(
    (m) => m.ProductFormModal
  )
);
const StockInModal = dynamic(() =>
  import("@/components/inventory/StockInModal").then((m) => m.StockInModal)
);
const StockAuditModal = dynamic(() =>
  import("@/components/inventory/StockAuditModal").then(
    (m) => m.StockAuditModal
  )
);
const MovementHistorySheet = dynamic(() =>
  import("@/components/inventory/MovementHistorySheet").then(
    (m) => m.MovementHistorySheet
  )
);

type FilterMode = "all" | "low" | "out" | "dead";

interface InventoryManagerProps {
  products: Product[];
  movements: StockMovement[];
  soldProductIdsLast30d: string[];
  role: UserRole;
}

export function InventoryManager({
  products,
  movements,
  soldProductIdsLast30d,
  role,
}: InventoryManagerProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [editingProduct, setEditingProduct] = useState<Product | null | undefined>(
    undefined
  );
  const [stockInProduct, setStockInProduct] = useState<Product | null>(null);
  const [auditProduct, setAuditProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);

  const lowCount = useMemo(
    () =>
      products.filter(
        (p) => p.stock_qty > 0 && p.stock_qty <= p.low_stock_threshold
      ).length,
    [products]
  );

  const outCount = useMemo(
    () => products.filter((p) => p.stock_qty <= 0).length,
    [products]
  );

  const deadStockIds = useMemo(
    () => getDeadStockIds(products, new Set(soldProductIdsLast30d)),
    [products, soldProductIdsLast30d]
  );

  const valuation = useMemo(
    () => calculateInventoryValuation(products),
    [products]
  );

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (filter === "low") {
        return p.stock_qty > 0 && p.stock_qty <= p.low_stock_threshold;
      }
      if (filter === "out") {
        return p.stock_qty <= 0;
      }
      if (filter === "dead") {
        return deadStockIds.has(p.id);
      }
      return true;
    });
  }, [products, deferredQuery, filter, deadStockIds]);

  const movementsForSelected = useMemo(() => {
    if (!historyProduct) return [];
    return movements.filter((m) => m.product_id === historyProduct.id);
  }, [movements, historyProduct]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-[var(--color-foreground)]">
            ระบบเช็คของ &amp; สต็อก
          </h1>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            รับของเข้า ตรวจนับจริง และแจ้งเตือนของใกล้หมด
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditingProduct(null)}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 text-xs font-semibold text-white transition-all duration-150 hover:bg-slate-800 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>เพิ่มสินค้า</span>
        </button>
      </div>

      {role === "owner" ? (
        <div className="animate-slide-up grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              ทุนสต็อกคงเหลือ
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-[var(--color-foreground)] sm:text-base">
              {formatBaht(valuation.totalCostValue)}
            </p>
            <p className="tabular-nums text-[10px] text-[var(--color-muted-foreground)]">
              {valuation.totalUnits.toLocaleString()} ตัว
            </p>
          </div>
          <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              มูลค่าราคาขายรวม
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-emerald-700 sm:text-base">
              {formatBaht(valuation.totalRetailValue)}
            </p>
            <p className="tabular-nums text-[10px] text-[var(--color-muted-foreground)]">
              คาดกำไร +{formatBaht(valuation.potentialProfit)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFilter((prev) => (prev === "dead" ? "all" : "dead"))}
            className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
              filter === "dead"
                ? "border-amber-400 bg-amber-50"
                : "border-[var(--color-border)] bg-white hover:bg-slate-50"
            }`}
          >
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              ค้างสต็อก &gt;30 วัน
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-amber-800 sm:text-base">
              {deadStockIds.size} รายการ
            </p>
            <p className="text-[10px] text-[var(--color-muted-foreground)]">
              {filter === "dead" ? "แตะเพื่อดูทั้งหมด" : "แตะเพื่อกรอง"}
            </p>
          </button>
        </div>
      ) : null}

      {lowCount > 0 || outCount > 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            แจ้งเตือนสต็อก: ใกล้หมด{" "}
            <strong className="tabular-nums">{lowCount}</strong> รายการ, หมดแล้ว{" "}
            <strong className="tabular-nums">{outCount}</strong> รายการ
          </span>
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อเสื้อผ้า..."
            className="min-h-10 w-full rounded-xl border border-[var(--color-border)] bg-white pl-10 pr-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "all", label: `ทั้งหมด (${products.length})` },
              { key: "low", label: `ใกล้หมด (${lowCount})` },
              { key: "out", label: `หมด (${outCount})` },
              { key: "dead", label: `ค้างสต็อก (${deadStockIds.size})` },
            ] as const
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`tabular-nums min-h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-all duration-150 active:scale-95 ${
                filter === chip.key
                  ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                  : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-slate-50"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-white p-8 text-center text-sm text-[var(--color-muted-foreground)]">
          ไม่พบรายการสินค้าในหมวดนี้
        </div>
      ) : (
        <div key={filter} className="animate-slide-up space-y-2.5">
          {filtered.map((product) => {
            const outOfStock = product.stock_qty <= 0;
            const lowStock =
              !outOfStock && product.stock_qty <= product.low_stock_threshold;
            const activeVariants = getActiveVariants(product);

            return (
              <div
                key={product.id}
                className="rounded-xl border border-[var(--color-border)] bg-white p-3.5"
              >
                <div className="flex items-center gap-3">
                  {product.image_url ? (
                    <Image
                      src={product.image_url}
                      alt={product.name}
                      width={48}
                      height={48}
                      className="h-12 w-12 shrink-0 rounded-xl border border-[var(--color-border)] object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: product.color_tag || "#334155" }}
                    >
                      <Shirt className="h-5 w-5" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-[var(--color-foreground)]">
                        {product.name}
                      </p>
                      {deadStockIds.has(product.id) ? (
                        <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          ค้าง &gt;30 วัน
                        </span>
                      ) : null}
                    </div>
                    <p className="tabular-nums text-xs text-[var(--color-muted-foreground)]">
                      ราคาขาย {formatBaht(Number(product.default_price))} ·
                      เตือนเมื่อ ≤ {product.low_stock_threshold}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`tabular-nums inline-block rounded-lg px-2.5 py-1 text-sm font-bold ${
                        outOfStock
                          ? "border border-red-200/70 bg-red-50 text-[var(--color-destructive)]"
                          : lowStock
                            ? "border border-amber-200/70 bg-amber-50/80 text-amber-800"
                            : "bg-slate-100 text-[var(--color-foreground)]"
                      }`}
                    >
                      {product.stock_qty} ตัว
                    </span>
                  </div>
                </div>

                {activeVariants.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {activeVariants.map((v) => {
                      const vOut = v.stock_qty <= 0;
                      const vLow = !vOut && v.stock_qty <= v.low_stock_threshold;
                      return (
                        <span
                          key={v.id}
                          className="tabular-nums inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50/70 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              vOut
                                ? "bg-red-500"
                                : vLow
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                            }`}
                            aria-hidden="true"
                          />
                          <span>{v.label}:</span>
                          <span className="font-semibold text-[var(--color-foreground)]">
                            {v.stock_qty}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                ) : null}

                <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-[var(--color-border)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setStockInProduct(product)}
                    className="flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[var(--color-primary)] px-2 text-xs font-medium text-white transition-all duration-150 hover:bg-slate-800 active:scale-95"
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                    <span>รับเข้า</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditProduct(product)}
                    className="flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2 text-xs font-medium text-slate-700 transition-all duration-150 hover:bg-slate-50 active:scale-95"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>เช็คจริง</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryProduct(product)}
                    className="flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2 text-xs font-medium text-slate-700 transition-all duration-150 hover:bg-slate-50 active:scale-95"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>ประวัติ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(product)}
                    className="flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2 text-xs font-medium text-slate-700 transition-all duration-150 hover:bg-slate-50 active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>แก้ไข</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editingProduct !== undefined ? (
        <ProductFormModal
          product={editingProduct}
          role={role}
          onClose={() => setEditingProduct(undefined)}
        />
      ) : null}

      {stockInProduct ? (
        <StockInModal
          product={stockInProduct}
          role={role}
          onClose={() => setStockInProduct(null)}
        />
      ) : null}

      {auditProduct ? (
        <StockAuditModal
          product={auditProduct}
          onClose={() => setAuditProduct(null)}
        />
      ) : null}

      {historyProduct ? (
        <MovementHistorySheet
          product={historyProduct}
          movements={movementsForSelected}
          onClose={() => setHistoryProduct(null)}
        />
      ) : null}
    </div>
  );
}
