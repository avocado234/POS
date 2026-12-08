function formatTag(id: string, value: string): string {
  const length = value.length.toString().padStart(2, "0");
  return `${id}${length}${value}`;
}

export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function normalizePromptPayTarget(rawTarget: string): {
  subTag: "01" | "02";
  formattedValue: string;
} {
  const digits = rawTarget.replace(/\D/g, "");

  if (digits.length === 10 && digits.startsWith("0")) {
    return {
      subTag: "01",
      formattedValue: `0066${digits.slice(1)}`,
    };
  }

  if (digits.length === 11 && digits.startsWith("66")) {
    return {
      subTag: "01",
      formattedValue: `00${digits}`,
    };
  }

  if (digits.length === 13) {
    return {
      subTag: "02",
      formattedValue: digits,
    };
  }

  throw new Error(
    "กรุณาระบุเบอร์โทรศัพท์ 10 หลัก หรือเลขบัตร/เลขผู้เสียภาษี 13 หลัก"
  );
}

export function isValidPromptPayId(rawTarget: string): boolean {
  try {
    normalizePromptPayTarget(rawTarget);
    return true;
  } catch {
    return false;
  }
}

export function generatePromptPayPayload(
  rawTarget: string,
  amount?: number
): string {
  const { subTag, formattedValue } = normalizePromptPayTarget(rawTarget);
  const hasAmount = typeof amount === "number" && amount > 0;

  const merchantAccount =
    formatTag("00", "A000000677010111") + formatTag(subTag, formattedValue);

  const segments = [
    formatTag("00", "01"),
    formatTag("01", hasAmount ? "12" : "11"),
    formatTag("29", merchantAccount),
    formatTag("53", "764"),
  ];

  if (hasAmount) {
    segments.push(formatTag("54", amount.toFixed(2)));
  }

  segments.push(formatTag("58", "TH"));

  const payloadWithoutCrc = `${segments.join("")}6304`;
  return `${payloadWithoutCrc}${crc16Ccitt(payloadWithoutCrc)}`;
}
