import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_CATEGORIES,
  type AppSettings,
  type Product,
  type Sale,
  type StockMovement,
} from '../domain/types';

export class MotoTiaDB extends Dexie {
  products!: Table<Product, string>;
  stockMovements!: Table<StockMovement, string>;
  sales!: Table<Sale, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('mototia_local_db');
    this.version(1).stores({
      products: 'id, name, category, active, stock, updatedAt',
      stockMovements: 'id, productId, type, saleId, createdAt',
      sales: 'id, folio, status, paymentMethod, createdAt',
      settings: 'id',
    });
  }
}

export const db = new MotoTiaDB();

export function createDefaultSettings(): AppSettings {
  return {
    id: 'app',
    storeName: 'MotoTia Accesorios',
    bcvRate: 0,
    bcvRateSource: 'auto',
    pagoMovil: {
      bank: '',
      phone: '',
      idNumber: '',
      holderName: '',
    },
    categories: [...DEFAULT_CATEGORIES],
    lastFolio: 0,
  };
}

export async function ensureDefaultSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('app');
  if (existing) return existing;
  const defaults = createDefaultSettings();
  await db.settings.put(defaults);
  return defaults;
}
