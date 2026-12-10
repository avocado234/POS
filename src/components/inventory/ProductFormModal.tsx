"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { X, Upload, Trash2, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  deleteProductAction,
  upsertProductAction,
} from "@/app/(app)/inventory/actions";
import { formatBaht } from "@/lib/format";
import { getActiveVariants } from "@/lib/variants";
import type { PaymentMethod, Product, UserRole } from "@/types/database";

interface VariantRowState {
  id?: string;
  label: string;
  stockStr: string;
  priceOverrideStr: string;
  costOverrideStr: string;
}

const COLOR_SWATCHES = [
  "#334155",
  "#059669",
  "#0284c7",
  "#7c3aed",
  "#db2777",
  "#d97706",
  "#dc2626",
  "#171717",
];

interface ProductFormModalProps {
  product: Product | null;
  role: UserRole;
  onClose: () => void;
}

export function ProductFormModal({
  product,
  role,
  onClose,
}: ProductFormModalProps) {
  const isEditing = Boolean(product);
  const [name, setName] = useState(product?.name ?? "");
  const [defaultPrice, setDefaultPrice] = useState(
    product ? String(product.default_price) : ""
  );
  const [costPrice, setCostPrice] = useState(
    product && typeof product.cost_price === "number"
      ? String(product.cost_price)
      : "0"
  );
  const [initialStock, setInitialStock] = useState("0");
  const [recordInitialExpense, setRecordInitialExpense] = useState(
    role === "owner"
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [lowThreshold, setLowThreshold] = useState(
    product ? String(product.low_stock_threshold) : "5"
  );
  const [colorTag, setColorTag] = useState(product?.color_tag ?? "#334155");
  const [imageUrl, setImageUrl] = useState<string | null>(
    product?.image_url ?? null
  );
  const initialActiveVariants = product ? getActiveVariants(product) : [];
  const [hasVariants, setHasVariants] = useState(
    initialActiveVariants.length > 0
  );
  const [variantRows, setVariantRows] = useState<VariantRowState[]>(() =>
    initialActiveVariants.map((v) => ({
      id: v.id,
      label: v.label,
      stockStr: String(v.stock_qty),
      priceOverrideStr:
        v.price_override !== null && v.price_override !== undefined
          ? String(v.price_override)
          : "",
      costOverrideStr:
        v.cost_override !== null && v.cost_override !== undefined
          ? String(v.cost_override)
          : "",
    }))
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("รูปภาพต้องมีขนาดไม่เกิน 5MB");
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(filePath, file, { upsert: true });

      if (uploadError) {
        setError(`อัปโหลดรูปไม่สำเร็จ: ${uploadError.message}`);
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("product-images").getPublicUrl(filePath);
      setImageUrl(publicUrl);
    } catch {
      setError("เกิดข้อผิดพลาดระหว่างอัปโหลดรูปภาพ");
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedVariants = hasVariants
      ? variantRows.map((row) => ({
          id: row.id,
          label: row.label.trim(),
          stockQty: row.id
            ? undefined
            : Math.max(Math.trunc(Number(row.stockStr) || 0), 0),
          priceOverride:
            row.priceOverrideStr.trim() !== ""
              ? Math.max(Number(row.priceOverrideStr) || 0, 0)
              : null,
          costOverride:
            role === "owner"
              ? row.costOverrideStr.trim() !== ""
                ? Math.max(Number(row.costOverrideStr) || 0, 0)
                : null
              : undefined,
        }))
      : isEditing && initialActiveVariants.length > 0
        ? []
        : undefined;

    if (hasVariants && (!parsedVariants || parsedVariants.length === 0)) {
      setError("กรุณาเพิ่มตัวเลือกไซส์/สีอย่างน้อย 1 รายการ หรือปิดโหมดแยกไซส์");
      return;
    }

    startTransition(async () => {
      const res = await upsertProductAction({
        id: product?.id,
        name: name.trim(),
        defaultPrice: Math.max(Number(defaultPrice) || 0, 0),
        costPrice:
          role === "owner" ? Math.max(Number(costPrice) || 0, 0) : undefined,
        initialStock:
          isEditing || hasVariants
            ? undefined
            : Math.max(Math.trunc(Number(initialStock) || 0), 0),
        recordInitialExpense:
          !isEditing && role === "owner" ? recordInitialExpense : false,
        paymentMethod,
        lowStockThreshold: Math.max(Math.trunc(Number(lowThreshold) || 0), 0),
        colorTag,
        imageUrl,
        variants: parsedVariants,
      });

      if (!res.ok) {
        setError(res.error ?? "บันทึกข้อมูลสินค้าไม่สำเร็จ");
        return;
      }
      onClose();
    });
  }

  function handleDelete() {
    if (!product) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteProductAction(product.id);
      if (!res.ok) {
        setError(res.error ?? "ลบสินค้าไม่สำเร็จ");
        return;
      }
      onClose();
    });
  }

  const content = (
    <div
      className="animate-fade-in fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "แก้ไขรายการสินค้า" : "เพิ่มรายการสินค้าใหม่"}
    >
      <div className="animate-sheet-up flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl bg-[var(--color-card)] pb-[env(safe-area-inset-bottom)] sm:rounded-2xl sm:pb-0">
        <div
          className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-200 sm:hidden"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3.5">
          <h2 className="text-base font-semibold">
            {isEditing ? "แก้ไขรายการสินค้า" : "เพิ่มรายการสินค้าใหม่"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--color-muted-foreground)] hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-4"
        >
          <div>
            <label
              htmlFor="product-name"
              className="mb-1 block text-sm font-medium"
            >
              ชื่อรายการเสื้อผ้า
            </label>
            <input
              id="product-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น เสื้อยืด, เสื้อคอปก, เสื้อแขนยาว"
              className="min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="product-price"
                className="mb-1 block text-sm font-medium"
              >
                ราคาขายปกติ (บาท)
              </label>
              <input
                id="product-price"
                type="number"
                min={0}
                step="1"
                inputMode="decimal"
                required
                value={defaultPrice}
                onChange={(e) => setDefaultPrice(e.target.value)}
                placeholder="199"
                className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>

            {!isEditing && !hasVariants ? (
              <div>
                <label
                  htmlFor="product-stock"
                  className="mb-1 block text-sm font-medium"
                >
                  จำนวนตั้งต้น (ตัว)
                </label>
                <input
                  id="product-stock"
                  type="number"
                  min={0}
                  step="1"
                  inputMode="numeric"
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="product-threshold"
                  className="mb-1 block text-sm font-medium"
                >
                  แจ้งเตือนใกล้หมด (ตัว)
                </label>
                <input
                  id="product-threshold"
                  type="number"
                  min={0}
                  step="1"
                  inputMode="numeric"
                  value={lowThreshold}
                  onChange={(e) => setLowThreshold(e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>
            )}
          </div>

          {role === "owner" ? (
            <div>
              <label
                htmlFor="product-cost"
                className="mb-1 block text-sm font-medium"
              >
                ต้นทุนต่อตัว (บาท){" "}
                <span className="text-xs font-normal text-[var(--color-muted-foreground)]">
                  (เห็นเฉพาะเจ้าของร้าน)
                </span>
              </label>
              <input
                id="product-cost"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0"
                className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
          ) : null}

          {!isEditing &&
          role === "owner" &&
          Math.max(Math.trunc(Number(initialStock) || 0), 0) *
            Math.max(Number(costPrice) || 0, 0) >
            0 ? (
            <div className="space-y-2.5 rounded-xl border border-[var(--color-border)] bg-slate-50 p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <div>
                  <span className="block text-sm font-medium text-[var(--color-foreground)]">
                    บันทึกลงรายจ่ายซื้อสินค้าเข้าร้านอัตโนมัติ
                  </span>
                  <span className="tabular-nums text-xs text-[var(--color-muted-foreground)]">
                    ยอดรายจ่าย ={" "}
                    {formatBaht(
                      Math.max(Math.trunc(Number(initialStock) || 0), 0) *
                        Math.max(Number(costPrice) || 0, 0),
                      true
                    )}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={recordInitialExpense}
                  onChange={(e) => setRecordInitialExpense(e.target.checked)}
                  className="h-5 w-5 accent-[var(--color-primary)]"
                />
              </label>

              {recordInitialExpense ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("cash")}
                    className={`min-h-9 cursor-pointer rounded-lg border text-xs font-medium ${
                      paymentMethod === "cash"
                        ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                        : "border-[var(--color-border)] bg-white"
                    }`}
                  >
                    จ่ายเงินสด
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("transfer")}
                    className={`min-h-9 cursor-pointer rounded-lg border text-xs font-medium ${
                      paymentMethod === "transfer"
                        ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                        : "border-[var(--color-border)] bg-white"
                    }`}
                  >
                    โอนจ่าย
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {!isEditing && !hasVariants ? (
            <div>
              <label
                htmlFor="product-threshold-new"
                className="mb-1 block text-sm font-medium"
              >
                แจ้งเตือนเมื่อเหลือไม่เกิน (ตัว)
              </label>
              <input
                id="product-threshold-new"
                type="number"
                min={0}
                step="1"
                inputMode="numeric"
                value={lowThreshold}
                onChange={(e) => setLowThreshold(e.target.value)}
                className="tabular-nums min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
          ) : null}

          {/* Optional Flexible Variants (Size / Color) */}
          <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white">
            <div className="flex items-center justify-between gap-2 px-3.5 py-3">
              <span className="text-sm font-medium text-[var(--color-foreground)]">
                แยกไซส์ / สี
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={hasVariants}
                aria-label="เปิด/ปิดแยกไซส์หรือสี"
                onClick={() => {
                  const next = !hasVariants;
                  setHasVariants(next);
                  if (next && variantRows.length === 0) {
                    setVariantRows([
                      {
                        label: "S",
                        stockStr: "0",
                        priceOverrideStr: "",
                        costOverrideStr: "",
                      },
                      {
                        label: "M",
                        stockStr: "0",
                        priceOverrideStr: "",
                        costOverrideStr: "",
                      },
                      {
                        label: "L",
                        stockStr: "0",
                        priceOverrideStr: "",
                        costOverrideStr: "",
                      },
                    ]);
                  }
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                  hasVariants ? "bg-[var(--color-primary)]" : "bg-slate-200"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    hasVariants ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {hasVariants ? (
              <div className="space-y-3 border-t border-slate-100 px-3.5 pb-3.5 pt-3">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setVariantRows((prev) => {
                        const existing = new Set(
                          prev.map((r) => r.label.toLowerCase())
                        );
                        const additions = ["S", "M", "L", "XL"]
                          .filter((s) => !existing.has(s.toLowerCase()))
                          .map((s) => ({
                            label: s,
                            stockStr: "0",
                            priceOverrideStr: "",
                            costOverrideStr: "",
                          }));
                        return [...prev, ...additions];
                      })
                    }
                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 active:scale-95"
                  >
                    + ชุด S–XL
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setVariantRows((prev) => [
                        ...prev,
                        {
                          label: "",
                          stockStr: "0",
                          priceOverrideStr: "",
                          costOverrideStr: "",
                        },
                      ])
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 active:scale-95"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>เพิ่มตัวเลือก</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {variantRows.map((row, idx) => (
                    <div
                      key={row.id ?? `new-${idx}`}
                      className="space-y-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_2rem] items-center gap-1.5">
                        <input
                          type="text"
                          required
                          value={row.label}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, label: e.target.value } : r
                              )
                            )
                          }
                          placeholder="ไซส์/สี เช่น M, ดำ-L"
                          className="min-h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 text-xs font-medium focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
                        />
                        {row.id ? (
                          <span className="tabular-nums w-full min-w-0 truncate rounded-lg border border-slate-200 bg-slate-50/60 px-1.5 py-2 text-center text-xs font-semibold text-slate-600">
                            {row.stockStr} ตัว
                          </span>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            step="1"
                            inputMode="numeric"
                            value={row.stockStr}
                            onChange={(e) =>
                              setVariantRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, stockStr: e.target.value }
                                    : r
                                )
                              )
                            }
                            placeholder="จำนวน"
                            aria-label="สต็อกตั้งต้น"
                            className="tabular-nums min-h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 px-1.5 text-center text-xs focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setVariantRows((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label="ลบตัวเลือก"
                          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-[var(--color-destructive)] active:scale-95"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div
                        className={`grid gap-1.5 ${role === "owner" ? "grid-cols-2" : "grid-cols-1"}`}
                      >
                        <div>
                          <label className="mb-0.5 block text-[10px] text-[var(--color-muted-foreground)]">
                            ราคาขาย
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="1"
                            inputMode="decimal"
                            value={row.priceOverrideStr}
                            onChange={(e) =>
                              setVariantRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, priceOverrideStr: e.target.value }
                                    : r
                                )
                              )
                            }
                            placeholder="ราคาปกติ"
                            className="tabular-nums min-h-8 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 px-2 text-right text-xs focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
                          />
                        </div>
                        {role === "owner" ? (
                          <div>
                            <label className="mb-0.5 block text-[10px] text-[var(--color-muted-foreground)]">
                              ต้นทุน
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              inputMode="decimal"
                              value={row.costOverrideStr}
                              onChange={(e) =>
                                setVariantRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          costOverrideStr: e.target.value,
                                        }
                                      : r
                                  )
                                )
                              }
                              placeholder="ต้นทุนปกติ"
                              className="tabular-nums min-h-8 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 px-2 text-right text-xs focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-medium">
              สีป้ายสินค้า (กรณีไม่ใส่รูป)
            </span>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColorTag(hex)}
                  aria-label={`เลือกสี ${hex}`}
                  className={`h-9 w-9 cursor-pointer rounded-full border-2 transition-transform ${
                    colorTag === hex
                      ? "scale-110 border-slate-900 ring-2 ring-slate-900/20"
                      : "border-white"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-medium">
              รูปภาพสินค้า (ไม่บังคับ)
            </span>
            <div className="flex items-center gap-3">
              {imageUrl ? (
                <Image
                  src={imageUrl}
                  alt="ตัวอย่างรูปสินค้า"
                  width={64}
                  height={64}
                  className="h-16 w-16 rounded-xl border border-[var(--color-border)] object-cover"
                />
              ) : null}
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] bg-slate-50 px-3 text-sm font-medium hover:bg-slate-100">
                <Upload className="h-4 w-4" />
                <span>{uploading ? "กำลังอัปโหลด..." : "เลือกรูป / ถ่ายรูป"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
              {imageUrl ? (
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  className="cursor-pointer text-xs text-[var(--color-destructive)] hover:underline"
                >
                  ลบรูป
                </button>
              ) : null}
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-[var(--color-destructive)]"
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="submit"
              disabled={isPending || uploading}
              className="min-h-12 w-full cursor-pointer rounded-xl bg-[var(--color-primary)] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {isPending ? "กำลังบันทึก..." : "บันทึกสินค้า"}
            </button>

            {isEditing && role === "owner" ? (
              <button
                type="button"
                disabled={isPending}
                onClick={handleDelete}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 text-sm font-medium text-[var(--color-destructive)] hover:bg-red-100"
              >
                <Trash2 className="h-4 w-4" />
                <span>ปิดการใช้งานสินค้านี้</span>
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document === "undefined") {
    return content;
  }

  return createPortal(content, document.body);
}
