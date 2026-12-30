import { db, ensureDefaultSettings } from '../db/database';
import type { BackupPayload } from '../domain/types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export interface BackupStats {
  products: number;
  sales: number;
  movements: number;
}

export async function exportBackupJson(): Promise<{
  filename: string;
  json: string;
  stats: BackupStats;
}> {
  const [products, stockMovements, sales, settings] = await Promise.all([
    db.products.toArray(),
    db.stockMovements.toArray(),
    db.sales.toArray(),
    ensureDefaultSettings(),
  ]);

  const payload: BackupPayload = {
    app: 'MotoTia',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      products,
      stockMovements,
      sales,
      settings,
    },
  };

  const json = JSON.stringify(payload);
  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    filename: `mototia-respaldo-${dateStamp}.json`,
    json,
    stats: {
      products: products.length,
      sales: sales.length,
      movements: stockMovements.length,
    },
  };
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!isRecord(raw)) {
    throw new Error('El archivo no contiene un objeto JSON válido.');
  }
  if (raw.app !== 'MotoTia' || raw.version !== 1) {
    throw new Error('Este archivo no corresponde a un respaldo compatible de MotoTia (v1).');
  }
  if (!isRecord(raw.data)) {
    throw new Error('El respaldo no incluye la sección de datos.');
  }

  const { products, stockMovements, sales, settings } = raw.data;

  if (!Array.isArray(products)) {
    throw new Error('El respaldo no contiene una lista válida de productos.');
  }
  if (!Array.isArray(stockMovements)) {
    throw new Error('El respaldo no contiene una lista válida de movimientos.');
  }
  if (!Array.isArray(sales)) {
    throw new Error('El respaldo no contiene una lista válida de ventas.');
  }
  if (!isRecord(settings) || settings.id !== 'app') {
    throw new Error('El respaldo no contiene la configuración válida.');
  }

  for (const p of products) {
    if (
      !isRecord(p) ||
      typeof p.id !== 'string' ||
      typeof p.name !== 'string' ||
      typeof p.priceUsd !== 'number' ||
      typeof p.stock !== 'number'
    ) {
      throw new Error('Uno o más productos en el respaldo están dañados.');
    }
  }

  for (const s of sales) {
    if (
      !isRecord(s) ||
      typeof s.id !== 'string' ||
      typeof s.folio !== 'number' ||
      !Array.isArray(s.items) ||
      typeof s.totalUsd !== 'number'
    ) {
      throw new Error('Una o más ventas en el respaldo están dañadas.');
    }
  }

  return raw as unknown as BackupPayload;
}

export async function importBackupJson(payload: BackupPayload): Promise<BackupStats> {
  const { products, stockMovements, sales, settings } = payload.data;

  await db.transaction(
    'rw',
    [db.products, db.stockMovements, db.sales, db.settings],
    async () => {
      await Promise.all([
        db.products.clear(),
        db.stockMovements.clear(),
        db.sales.clear(),
        db.settings.clear(),
      ]);

      if (products.length > 0) await db.products.bulkPut(products);
      if (stockMovements.length > 0) await db.stockMovements.bulkPut(stockMovements);
      if (sales.length > 0) await db.sales.bulkPut(sales);
      await db.settings.put({ ...settings, id: 'app' });
    },
  );

  return {
    products: products.length,
    sales: sales.length,
    movements: stockMovements.length,
  };
}
