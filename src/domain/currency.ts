export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function usdToBs(usd: number, rate: number): number {
  if (!Number.isFinite(usd) || !Number.isFinite(rate) || rate <= 0) {
    return 0;
  }
  return round2(usd * rate);
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const bsFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const rateFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export function formatUsd(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}$${usdFormatter.format(Math.abs(safe))}`;
}

export function formatBs(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}Bs. ${bsFormatter.format(Math.abs(safe))}`;
}

export function formatRate(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return 'Sin tasa';
  return `${rateFormatter.format(value)} Bs/$`;
}

/**
 * Accepts decimal numbers with either comma or dot (common on Spanish mobile keyboards).
 * Also handles grouped inputs like "1.250,50" or "1,250.50".
 */
export function parseLocaleNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return null;

  let normalized = trimmed;
  const hasComma = trimmed.includes(',');
  const hasDot = trimmed.includes('.');

  if (hasComma && hasDot) {
    if (trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')) {
      normalized = trimmed.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = trimmed.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = trimmed.replace(',', '.');
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

export function parsePositiveNumber(raw: string): number | null {
  const parsed = parseLocaleNumber(raw);
  if (parsed === null || parsed <= 0) return null;
  return parsed;
}

export function parseNonNegativeNumber(raw: string): number | null {
  const parsed = parseLocaleNumber(raw);
  if (parsed === null || parsed < 0) return null;
  return parsed;
}

export function parseNonNegativeInt(raw: string): number | null {
  const parsed = parseLocaleNumber(raw);
  if (parsed === null || parsed < 0 || !Number.isInteger(parsed)) return null;
  return parsed;
}
