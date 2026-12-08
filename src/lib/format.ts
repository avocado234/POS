const BANGKOK_TZ = "Asia/Bangkok";

export function formatBaht(amount: number, showDecimals = false): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safeAmount);
}

export function formatDateTimeTH(isoString: string): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: BANGKOK_TZ,
    day: "2-digit",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoString));
}

export function formatDateTH(isoString: string): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: BANGKOK_TZ,
    day: "2-digit",
    month: "short",
    year: "2-digit",
  }).format(new Date(isoString));
}

export function formatTimeTH(isoString: string): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: BANGKOK_TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoString));
}

export function getBangkokDateStr(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BANGKOK_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function shiftBangkokDate(days: number): string {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return getBangkokDateStr(date);
}

export function getBangkokMonthStartStr(): string {
  const today = getBangkokDateStr();
  return `${today.slice(0, 7)}-01`;
}

export function toBangkokDayRange(
  startDateStr: string,
  endDateStr: string
): { startIso: string; endIso: string } {
  return {
    startIso: `${startDateStr}T00:00:00+07:00`,
    endIso: `${endDateStr}T23:59:59.999+07:00`,
  };
}
