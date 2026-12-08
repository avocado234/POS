"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { generatePromptPayPayload } from "@/lib/promptpay";
import { formatBaht } from "@/lib/format";

interface PromptPayQrProps {
  promptpayId: string | null;
  accountName?: string | null;
  amount?: number;
}

interface QrState {
  key: string;
  dataUrl: string | null;
  error: string | null;
}

export function PromptPayQr({
  promptpayId,
  accountName,
  amount,
}: PromptPayQrProps) {
  const targetKey = promptpayId ? `${promptpayId}:${amount ?? 0}` : "";
  const [state, setState] = useState<QrState>({
    key: "",
    dataUrl: null,
    error: null,
  });

  useEffect(() => {
    let active = true;
    if (!promptpayId) {
      return;
    }

    async function buildQr() {
      try {
        const payload = generatePromptPayPayload(promptpayId!, amount);
        const url = await QRCode.toDataURL(payload, {
          width: 220,
          margin: 1,
          color: { dark: "#0f172a", light: "#ffffff" },
        });
        if (active) {
          setState({ key: targetKey, dataUrl: url, error: null });
        }
      } catch (err) {
        if (active) {
          setState({
            key: targetKey,
            dataUrl: null,
            error:
              err instanceof Error
                ? err.message
                : "ไม่สามารถสร้าง QR พร้อมเพย์ได้",
          });
        }
      }
    }

    buildQr();
    return () => {
      active = false;
    };
  }, [promptpayId, amount, targetKey]);

  const isCurrent = state.key === targetKey;
  const dataUrl = isCurrent ? state.dataUrl : null;
  const error = isCurrent ? state.error : null;

  if (!promptpayId) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-center text-sm text-amber-900">
        ยังไม่ได้ตั้งค่าเบอร์พร้อมเพย์ในหน้า <strong>ตั้งค่า</strong>
        <br />
        <span className="text-xs text-amber-800">
          สามารถกดรับเงินโอนได้ตามปกติ หรือให้เจ้าของร้านเพิ่มเลขพร้อมเพย์ภายหลัง
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-center text-xs text-[var(--color-destructive)]">
        {error}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center rounded-xl border border-[var(--color-border)] bg-white p-4">
      <div className="mb-2 rounded-md bg-sky-900 px-3 py-1 text-xs font-semibold tracking-wide text-white">
        THAI QR PROMPTPAY
      </div>
      {dataUrl ? (
        <Image
          src={dataUrl}
          alt="QR พร้อมเพย์สำหรับรับชำระเงิน"
          width={200}
          height={200}
          unoptimized
          className="h-48 w-48 rounded-lg"
        />
      ) : (
        <div className="flex h-48 w-48 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">
          กำลังสร้าง QR...
        </div>
      )}
      {typeof amount === "number" && amount > 0 ? (
        <p className="tabular-nums mt-2 text-lg font-bold text-[var(--color-foreground)]">
          {formatBaht(amount, true)}
        </p>
      ) : null}
      {accountName ? (
        <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
          {accountName}
        </p>
      ) : null}
    </div>
  );
}
