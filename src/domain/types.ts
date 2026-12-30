export type PaymentMethod =
  | 'pago_movil'
  | 'punto_venta'
  | 'efectivo_bs'
  | 'efectivo_usd'
  | 'zelle'
  | 'binance';

export interface PaymentMethodMeta {
  id: PaymentMethod;
  label: string;
  shortLabel: string;
  currency: 'BS' | 'USD';
  supportsReference: boolean;
}

export const PAYMENT_METHODS: readonly PaymentMethodMeta[] = [
  {
    id: 'pago_movil',
    label: 'Pago Móvil',
    shortLabel: 'Pago Móvil',
    currency: 'BS',
    supportsReference: true,
  },
  {
    id: 'punto_venta',
    label: 'Punto de Venta',
    shortLabel: 'Punto',
    currency: 'BS',
    supportsReference: true,
  },
  {
    id: 'efectivo_bs',
    label: 'Efectivo Bs.',
    shortLabel: 'Efec. Bs.',
    currency: 'BS',
    supportsReference: false,
  },
  {
    id: 'efectivo_usd',
    label: 'Efectivo $',
    shortLabel: 'Efec. $',
    currency: 'USD',
    supportsReference: false,
  },
  {
    id: 'zelle',
    label: 'Zelle',
    shortLabel: 'Zelle',
    currency: 'USD',
    supportsReference: true,
  },
  {
    id: 'binance',
    label: 'Binance USDT',
    shortLabel: 'Binance',
    currency: 'USD',
    supportsReference: true,
  },
] as const;

export function getPaymentMethodMeta(id: PaymentMethod): PaymentMethodMeta {
  return PAYMENT_METHODS.find((m) => m.id === id) ?? PAYMENT_METHODS[0];
}

export interface Product {
  id: string;
  name: string;
  category: string;
  sku?: string;
  costUsd: number;
  priceUsd: number;
  stock: number;
  minStock: number;
  imageDataUrl?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  name: string;
  category: string;
  sku?: string;
  costUsd: number;
  priceUsd: number;
  stock: number;
  minStock: number;
  imageDataUrl?: string;
}

export type StockMovementType =
  | 'IN'
  | 'OUT'
  | 'ADJUSTMENT'
  | 'SALE'
  | 'VOID_RETURN';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  unitCostUsd?: number;
  reason: string;
  saleId?: string;
  createdAt: string;
}

export interface SaleItem {
  productId: string;
  name: string;
  sku?: string;
  imageDataUrl?: string;
  qty: number;
  unitPriceUsd: number;
  unitCostUsd: number;
  subtotalUsd: number;
  subtotalCostUsd: number;
  profitUsd: number;
}

export type SaleStatus = 'COMPLETED' | 'VOIDED';

export interface Sale {
  id: string;
  folio: number;
  status: SaleStatus;
  items: SaleItem[];
  bcvRate: number;
  totalUsd: number;
  totalCostUsd: number;
  totalProfitUsd: number;
  totalBs: number;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  customerName?: string;
  notes?: string;
  voidReason?: string;
  voidedAt?: string;
  createdAt: string;
}

export interface PagoMovilInfo {
  bank: string;
  phone: string;
  idNumber: string;
  holderName: string;
}

export type BcvSource = 'auto' | 'manual';

export interface AppSettings {
  id: 'app';
  storeName: string;
  bcvRate: number;
  bcvRateSource: BcvSource;
  bcvProviderName?: string;
  bcvUpdatedAt?: string;
  bcvFetchedAt?: string;
  pagoMovil: PagoMovilInfo;
  categories: string[];
  lastFolio: number;
}

export interface CartItem {
  product: Product;
  qty: number;
}

export interface BackupPayload {
  app: 'MotoTia';
  version: 1;
  exportedAt: string;
  data: {
    products: Product[];
    stockMovements: StockMovement[];
    sales: Sale[];
    settings: AppSettings;
  };
}

export const DEFAULT_CATEGORIES: readonly string[] = [
  'Cascos',
  'Luces LED',
  'Aceites y Lubricantes',
  'Repuestos',
  'Guantes',
  'Seguridad',
  'Accesorios',
] as const;
