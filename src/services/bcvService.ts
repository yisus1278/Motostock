import { round4 } from '../domain/currency';

export interface BcvRateResult {
  rate: number;
  updatedAt: string;
  source: string;
}

const DOLAR_API_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';
const DOLAR_VZLA_URL = 'https://rates.dolarvzla.com/bcv/current.json';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toValidRate(value: unknown): number | null {
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value.replace(',', '.'))
        : Number.NaN;
  if (!Number.isFinite(num) || num <= 0) return null;
  return round4(num);
}

/**
 * Parses response from https://ve.dolarapi.com/v1/dolares/oficial
 * Expected shape: { promedio: number, fechaActualizacion: string, fuente?: string, nombre?: string }
 */
export function parseDolarApiResponse(json: unknown): BcvRateResult | null {
  if (!isRecord(json)) return null;
  const rate =
    toValidRate(json.promedio) ??
    toValidRate(json.venta) ??
    toValidRate(json.compra);
  if (rate === null) return null;

  const updatedAt =
    typeof json.fechaActualizacion === 'string' && json.fechaActualizacion.trim()
      ? json.fechaActualizacion
      : new Date().toISOString();

  return {
    rate,
    updatedAt,
    source: 'DolarApi (BCV)',
  };
}

/**
 * Parses response from https://rates.dolarvzla.com/bcv/current.json
 * Supports common shapes: { current: { usd, date } }, { usd, date }, { rate, date }, { bcv: { usd, date } }.
 */
export function parseDolarVzlaResponse(json: unknown): BcvRateResult | null {
  if (!isRecord(json)) return null;

  const nested = isRecord(json.current)
    ? json.current
    : isRecord(json.bcv)
      ? json.bcv
      : json;

  const rate =
    toValidRate(nested.usd) ??
    toValidRate(nested.rate) ??
    toValidRate(nested.promedio) ??
    toValidRate(nested.price) ??
    toValidRate(nested.value);

  if (rate === null) return null;

  const dateCandidate =
    nested.date ?? nested.updatedAt ?? nested.fecha ?? json.date ?? json.updatedAt;
  const updatedAt =
    typeof dateCandidate === 'string' && dateCandidate.trim()
      ? dateCandidate
      : new Date().toISOString();

  return {
    rate,
    updatedAt,
    source: 'DolarVZLA (BCV)',
  };
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} al consultar ${url}`);
    }
    return await response.json();
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchLiveBcvRate(timeoutMs = 8000): Promise<BcvRateResult> {
  const errors: string[] = [];

  try {
    const raw = await fetchJsonWithTimeout(DOLAR_API_URL, timeoutMs);
    const parsed = parseDolarApiResponse(raw);
    if (parsed) return parsed;
    errors.push('Formato inesperado en DolarApi');
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Error en DolarApi');
  }

  try {
    const raw = await fetchJsonWithTimeout(DOLAR_VZLA_URL, timeoutMs);
    const parsed = parseDolarVzlaResponse(raw);
    if (parsed) return parsed;
    errors.push('Formato inesperado en DolarVZLA');
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Error en DolarVZLA');
  }

  throw new Error(
    `No se pudo obtener la tasa BCV en línea (${errors.join(' · ')}). Verifica tu conexión o ingrésala manualmente.`,
  );
}
