import { requireRole } from "@/lib/auth/session";
import { getBangkokDateStr } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CashflowLedger } from "@/components/cashflow/CashflowLedger";
import type { Transaction } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function CashflowPage() {
  const supabase = await createClient();
  const today = getBangkokDateStr();

  const [, { data: transactions }] = await Promise.all([
    requireRole("owner"),
    supabase
      .from("transactions")
      .select(
        "id, type, category, amount, payment_method, occurred_at, note, receipt_path, is_auto"
      )
      .order("occurred_at", { ascending: false })
      .limit(1000),
  ]);

  return (
    <CashflowLedger
      transactions={(transactions ?? []) as Transaction[]}
      todayDate={today}
    />
  );
}
