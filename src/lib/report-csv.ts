import { buildCsvWithBom } from "@/lib/csv";
import type {
  CashflowPeriodSummary,
  GrossProfitSummary,
} from "@/lib/daily-summary";
import { formatDateTH, formatDateTimeTH } from "@/lib/format";
import type { Sale, Transaction } from "@/types/database";

export interface BuildReportCsvInput {
  storeName: string;
  startDate?: string;
  endDate?: string;
  transactions: Transaction[];
  sales: Sale[];
  summary: CashflowPeriodSummary;
  profitSummary: GrossProfitSummary;
}

function formatPeriodLabel(startDate?: string, endDate?: string): string {
  if (!startDate && !endDate) return "ทั้งหมด";
  const startLabel = startDate
    ? formatDateTH(`${startDate}T12:00:00+07:00`)
    : "-";
  const endLabel = endDate ? formatDateTH(`${endDate}T12:00:00+07:00`) : "-";
  return startLabel === endLabel ? startLabel : `${startLabel} ถึง ${endLabel}`;
}

function extractProductInfo(
  tx: Transaction,
  salesById: Map<string, Sale>
): { productLabel: string; qty: number | "" } {
  if (tx.reference_sale_id) {
    const sale = salesById.get(tx.reference_sale_id);
    if (sale?.sale_items && sale.sale_items.length > 0) {
      const names = sale.sale_items
        .map((item) => `${item.product_name} x${item.qty}`)
        .join(", ");
      const totalQty = sale.sale_items.reduce((sum, item) => sum + item.qty, 0);
      return { productLabel: names, qty: totalQty };
    }
  }

  // Parse auto stock-in note format: "รับของเข้า: <name> (<qty> ชิ้น)"
  const match = tx.note?.match(/^รับของเข้า:\s*(.+?)\s*\((\d+)\s*ชิ้น\)$/);
  if (match) {
    return {
      productLabel: match[1] ?? tx.category,
      qty: Number(match[2]),
    };
  }

  return { productLabel: "-", qty: "" };
}

export function buildReportCsv(input: BuildReportCsvInput): string {
  const salesById = new Map<string, Sale>();
  for (const sale of input.sales) {
    salesById.set(sale.id, sale);
  }

  const rows: Array<Array<string | number>> = [
    ["รายงานสรุปผลประกอบการร้าน", input.storeName],
    ["ช่วงเวลา", formatPeriodLabel(input.startDate, input.endDate)],
    ["วันที่ส่งออก", formatDateTimeTH(new Date().toISOString())],
    [],
    ["หัวข้อสรุปภาพรวม", "จำนวน / มูลค่า"],
    ["รายรับรวม (บาท)", input.summary.income.toFixed(2)],
    ["รายจ่ายรวม (บาท)", input.summary.expense.toFixed(2)],
    ["เงินคงเหลือสุทธิ (บาท)", input.summary.net.toFixed(2)],
    ["จำนวนบิลขาย (บิล)", input.sales.length],
    ["ส่วนลดท้ายบิลรวม (บาท)", input.profitSummary.totalDiscount.toFixed(2)],
    ["ยอดขายสินค้าสุทธิ (บาท)", input.profitSummary.totalRevenue.toFixed(2)],
    ["ต้นทุนสินค้าที่ขาย (บาท)", input.profitSummary.totalCost.toFixed(2)],
    ["กำไรขั้นต้นจากการขาย (บาท)", input.profitSummary.grossProfit.toFixed(2)],
    ["อัตรากำไรขั้นต้น (%)", `${input.profitSummary.marginPct}%`],
    [],
    ["รายละเอียดรายการรับ - จ่าย"],
  ];

  const txHeaders = [
    "วันที่-เวลา",
    "ประเภท",
    "หมวดหมู่",
    "ชื่อสินค้า / รายการ",
    "จำนวน (ตัว)",
    "รายรับ (บาท)",
    "รายจ่าย (บาท)",
    "ช่องทาง",
    "ที่มา",
    "หมายเหตุ",
  ];
  rows.push(txHeaders);

  for (const tx of input.transactions) {
    const amount = Number(tx.amount);
    const { productLabel, qty } = extractProductInfo(tx, salesById);
    rows.push([
      formatDateTimeTH(tx.occurred_at),
      tx.type === "income" ? "รายรับ" : "รายจ่าย",
      tx.category,
      productLabel,
      qty,
      tx.type === "income" ? amount.toFixed(2) : "",
      tx.type === "expense" ? amount.toFixed(2) : "",
      tx.payment_method === "cash" ? "เงินสด" : "โอน/พร้อมเพย์",
      tx.is_auto ? "อัตโนมัติ" : "บันทึกเอง",
      tx.note ?? "",
    ]);
  }

  rows.push([
    "รวมทั้งหมด",
    "",
    "",
    "",
    "",
    input.summary.income.toFixed(2),
    input.summary.expense.toFixed(2),
    "",
    "",
    `สุทธิ ${input.summary.net.toFixed(2)} บาท`,
  ]);

  if (input.profitSummary.byProduct.length > 0) {
    rows.push(
      [],
      ["สรุปยอดขายและกำไรตามรายการสินค้า"],
      [
        "ชื่อสินค้า",
        "จำนวนที่ขาย (ตัว)",
        "ยอดขายรวม (บาท)",
        "ต้นทุนรวม (บาท)",
        "กำไรขั้นต้น (บาท)",
      ]
    );

    let totalSoldQty = 0;
    for (const item of input.profitSummary.byProduct) {
      totalSoldQty += item.qty;
      rows.push([
        item.name,
        item.qty,
        item.revenue.toFixed(2),
        item.cost.toFixed(2),
        item.profit.toFixed(2),
      ]);
    }

    rows.push([
      "รวมทั้งหมด",
      totalSoldQty,
      input.profitSummary.totalRevenue.toFixed(2),
      input.profitSummary.totalCost.toFixed(2),
      input.profitSummary.grossProfit.toFixed(2),
    ]);
  }

  return buildCsvWithBom(rows[0] as string[], rows.slice(1));
}
