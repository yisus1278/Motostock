import { round2, round4, usdToBs } from '../domain/currency';
import type {
  AppSettings,
  BcvSource,
  CartItem,
  PagoMovilInfo,
  PaymentMethod,
  Product,
  ProductInput,
  Sale,
  SaleItem,
  StockMovement,
} from '../domain/types';
import { db, ensureDefaultSettings } from './database';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const name = input.name.trim();
  if (!name) throw new Error('El nombre del producto es obligatorio.');
  if (input.priceUsd <= 0) throw new Error('El precio de venta debe ser mayor a 0.');
  if (input.costUsd < 0) throw new Error('El costo no puede ser negativo.');
  if (input.stock < 0 || !Number.isInteger(input.stock)) {
    throw new Error('El stock inicial debe ser un número entero mayor o igual a 0.');
  }

  const now = new Date().toISOString();
  const product: Product = {
    id: generateId(),
    name,
    category: input.category.trim() || 'Accesorios',
    sku: input.sku?.trim() || undefined,
    costUsd: round2(input.costUsd),
    priceUsd: round2(input.priceUsd),
    stock: input.stock,
    minStock: Math.max(0, Math.floor(input.minStock)),
    imageDataUrl: input.imageDataUrl,
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction('rw', [db.products, db.stockMovements], async () => {
    await db.products.add(product);
    if (product.stock > 0) {
      const movement: StockMovement = {
        id: generateId(),
        productId: product.id,
        productName: product.name,
        type: 'IN',
        quantityDelta: product.stock,
        previousStock: 0,
        newStock: product.stock,
        unitCostUsd: product.costUsd,
        reason: 'Stock inicial',
        createdAt: now,
      };
      await db.stockMovements.add(movement);
    }
  });

  return product;
}

export async function updateProduct(
  id: string,
  input: Omit<ProductInput, 'stock'>,
): Promise<Product> {
  const existing = await db.products.get(id);
  if (!existing) throw new Error('El producto ya no existe.');

  const name = input.name.trim();
  if (!name) throw new Error('El nombre del producto es obligatorio.');
  if (input.priceUsd <= 0) throw new Error('El precio de venta debe ser mayor a 0.');
  if (input.costUsd < 0) throw new Error('El costo no puede ser negativo.');

  const updated: Product = {
    ...existing,
    name,
    category: input.category.trim() || 'Accesorios',
    sku: input.sku?.trim() || undefined,
    costUsd: round2(input.costUsd),
    priceUsd: round2(input.priceUsd),
    minStock: Math.max(0, Math.floor(input.minStock)),
    imageDataUrl: input.imageDataUrl,
    updatedAt: new Date().toISOString(),
  };

  await db.products.put(updated);
  return updated;
}

export async function archiveProduct(id: string): Promise<void> {
  const existing = await db.products.get(id);
  if (!existing) return;
  await db.products.update(id, {
    active: false,
    updatedAt: new Date().toISOString(),
  });
}

export interface AdjustStockInput {
  productId: string;
  type: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  reason: string;
  newCostUsd?: number;
}

export async function adjustStock(
  input: AdjustStockInput,
): Promise<{ product: Product; movement: StockMovement }> {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new Error('La cantidad debe ser un número entero mayor a 0.');
  }
  const reason = input.reason.trim() || 'Ajuste de inventario';

  return await db.transaction(
    'rw',
    [db.products, db.stockMovements],
    async () => {
      const product = await db.products.get(input.productId);
      if (!product) throw new Error('Producto no encontrado.');

      const delta = input.type === 'OUT' ? -input.quantity : input.quantity;
      const newStock = product.stock + delta;
      if (newStock < 0) {
        throw new Error(
          `Stock insuficiente para descontar ${input.quantity} und. (disponible: ${product.stock}).`,
        );
      }

      const now = new Date().toISOString();
      const updatedCost =
        input.newCostUsd !== undefined && input.newCostUsd >= 0
          ? round2(input.newCostUsd)
          : product.costUsd;

      const updatedProduct: Product = {
        ...product,
        stock: newStock,
        costUsd: updatedCost,
        updatedAt: now,
      };

      const movement: StockMovement = {
        id: generateId(),
        productId: product.id,
        productName: product.name,
        type: input.type,
        quantityDelta: delta,
        previousStock: product.stock,
        newStock,
        unitCostUsd: input.type === 'IN' ? updatedCost : undefined,
        reason,
        createdAt: now,
      };

      await db.products.put(updatedProduct);
      await db.stockMovements.add(movement);
      return { product: updatedProduct, movement };
    },
  );
}

export interface RecordSaleInput {
  cartItems: readonly CartItem[];
  bcvRate: number;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  customerName?: string;
  notes?: string;
  saleId?: string;
}

export async function recordSale(input: RecordSaleInput): Promise<Sale> {
  if (input.cartItems.length === 0) {
    throw new Error('Agrega al menos un producto al carrito.');
  }
  if (!Number.isFinite(input.bcvRate) || input.bcvRate <= 0) {
    throw new Error(
      'Configura o actualiza la tasa BCV antes de registrar el cobro.',
    );
  }

  const saleId = input.saleId ?? generateId();
  const now = new Date().toISOString();

  return await db.transaction(
    'rw',
    [db.products, db.sales, db.stockMovements, db.settings],
    async () => {
      // Idempotency guard against duplicate taps
      const existingSale = await db.sales.get(saleId);
      if (existingSale) return existingSale;

      const settings = await ensureDefaultSettings();
      const nextFolio = settings.lastFolio + 1;

      const saleItems: SaleItem[] = [];
      let totalUsd = 0;
      let totalCostUsd = 0;

      for (const cartItem of input.cartItems) {
        const qty = Math.floor(cartItem.qty);
        if (qty <= 0) continue;

        const product = await db.products.get(cartItem.product.id);
        if (!product || !product.active) {
          throw new Error(
            `El producto "${cartItem.product.name}" ya no está disponible.`,
          );
        }
        if (product.stock < qty) {
          throw new Error(
            `Stock insuficiente para "${product.name}". Disponible: ${product.stock}, solicitado: ${qty}.`,
          );
        }

        const subtotalUsd = round2(product.priceUsd * qty);
        const subtotalCostUsd = round2(product.costUsd * qty);
        const profitUsd = round2(subtotalUsd - subtotalCostUsd);

        saleItems.push({
          productId: product.id,
          name: product.name,
          sku: product.sku,
          imageDataUrl: product.imageDataUrl,
          qty,
          unitPriceUsd: product.priceUsd,
          unitCostUsd: product.costUsd,
          subtotalUsd,
          subtotalCostUsd,
          profitUsd,
        });

        totalUsd += subtotalUsd;
        totalCostUsd += subtotalCostUsd;

        const newStock = product.stock - qty;
        await db.products.update(product.id, {
          stock: newStock,
          updatedAt: now,
        });

        await db.stockMovements.add({
          id: generateId(),
          productId: product.id,
          productName: product.name,
          type: 'SALE',
          quantityDelta: -qty,
          previousStock: product.stock,
          newStock,
          saleId,
          reason: `Venta #${String(nextFolio).padStart(4, '0')}`,
          createdAt: now,
        });
      }

      if (saleItems.length === 0) {
        throw new Error('No hay productos válidos en el carrito.');
      }

      const roundedTotalUsd = round2(totalUsd);
      const roundedCostUsd = round2(totalCostUsd);
      const sale: Sale = {
        id: saleId,
        folio: nextFolio,
        status: 'COMPLETED',
        items: saleItems,
        bcvRate: round4(input.bcvRate),
        totalUsd: roundedTotalUsd,
        totalCostUsd: roundedCostUsd,
        totalProfitUsd: round2(roundedTotalUsd - roundedCostUsd),
        totalBs: usdToBs(roundedTotalUsd, input.bcvRate),
        paymentMethod: input.paymentMethod,
        paymentReference: input.paymentReference?.trim() || undefined,
        customerName: input.customerName?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
        createdAt: now,
      };

      await db.sales.add(sale);
      await db.settings.update('app', { lastFolio: nextFolio });
      return sale;
    },
  );
}

export async function voidSale(saleId: string, reason: string): Promise<Sale> {
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw new Error('Indica el motivo de la anulación.');
  }

  return await db.transaction(
    'rw',
    [db.products, db.sales, db.stockMovements],
    async () => {
      const sale = await db.sales.get(saleId);
      if (!sale) throw new Error('Venta no encontrada.');
      if (sale.status === 'VOIDED') {
        throw new Error('Esta venta ya fue anulada.');
      }

      const now = new Date().toISOString();
      for (const item of sale.items) {
        const product = await db.products.get(item.productId);
        if (!product) continue;

        const newStock = product.stock + item.qty;
        await db.products.update(product.id, {
          stock: newStock,
          updatedAt: now,
        });

        await db.stockMovements.add({
          id: generateId(),
          productId: product.id,
          productName: product.name,
          type: 'VOID_RETURN',
          quantityDelta: item.qty,
          previousStock: product.stock,
          newStock,
          saleId: sale.id,
          reason: `Anulación #${String(sale.folio).padStart(4, '0')}: ${trimmedReason}`,
          createdAt: now,
        });
      }

      const voidedSale: Sale = {
        ...sale,
        status: 'VOIDED',
        voidReason: trimmedReason,
        voidedAt: now,
      };
      await db.sales.put(voidedSale);
      return voidedSale;
    },
  );
}

export async function updateBcvRateSetting(params: {
  rate: number;
  source: BcvSource;
  providerName?: string;
  updatedAt?: string;
}): Promise<AppSettings> {
  if (!Number.isFinite(params.rate) || params.rate <= 0) {
    throw new Error('La tasa BCV debe ser mayor a 0.');
  }
  const current = await ensureDefaultSettings();
  const now = new Date().toISOString();
  const updated: AppSettings = {
    ...current,
    bcvRate: round4(params.rate),
    bcvRateSource: params.source,
    bcvProviderName: params.providerName,
    bcvUpdatedAt: params.updatedAt ?? now,
    bcvFetchedAt: now,
  };
  await db.settings.put(updated);
  return updated;
}

export async function updateStoreSettings(params: {
  storeName?: string;
  pagoMovil?: PagoMovilInfo;
  categories?: string[];
}): Promise<AppSettings> {
  const current = await ensureDefaultSettings();
  const updated: AppSettings = {
    ...current,
    storeName:
      params.storeName !== undefined
        ? params.storeName.trim() || 'MotoTia Accesorios'
        : current.storeName,
    pagoMovil: params.pagoMovil ?? current.pagoMovil,
    categories:
      params.categories && params.categories.length > 0
        ? params.categories
        : current.categories,
  };
  await db.settings.put(updated);
  return updated;
}

function makeDemoSvgDataUrl(
  bgTop: string,
  bgBottom: string,
  accent: string,
  glyph: string,
  label: string,
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgTop}"/>
        <stop offset="100%" stop-color="${bgBottom}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="320" fill="url(#g)"/>
    <circle cx="160" cy="136" r="78" fill="${accent}" opacity="0.18"/>
    <circle cx="160" cy="136" r="56" fill="${accent}" opacity="0.28"/>
    <g transform="translate(112, 88)" fill="none" stroke="#F8FAFC" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
    <text x="160" y="266" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="700" fill="#F8FAFC" letter-spacing="0.5">${label}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function seedDemoProducts(): Promise<number> {
  const demoItems: ProductInput[] = [
    {
      name: 'Casco Integral Negro Mate',
      category: 'Cascos',
      sku: 'CSC-001',
      costUsd: 26,
      priceUsd: 42,
      stock: 6,
      minStock: 2,
      imageDataUrl: makeDemoSvgDataUrl(
        '#0F172A',
        '#334155',
        '#EA580C',
        '<path d="M12 58c0-28 20-46 44-46 22 0 36 16 36 38v14c0 6-4 10-10 10H26c-8 0-14-6-14-16Z"/><path d="M52 28h28c8 0 12 8 12 16H48c-2-10 0-16 4-16Z" fill="#38BDF8" stroke="#F8FAFC"/>',
        'CASCO INTEGRAL',
      ),
    },
    {
      name: 'Bombillo LED H4 Turbo 6000K',
      category: 'Luces LED',
      sku: 'LED-H4',
      costUsd: 6.5,
      priceUsd: 12,
      stock: 14,
      minStock: 4,
      imageDataUrl: makeDemoSvgDataUrl(
        '#1E293B',
        '#0F172A',
        '#FACC15',
        '<circle cx="48" cy="40" r="22"/><path d="M36 60h24M40 72h16M48 4v8M16 14l6 6M80 14l-6 6M6 42h8M82 42h8"/>',
        'BOMBILLO LED H4',
      ),
    },
    {
      name: 'Aceite 20W-50 Semi-Sintético 1L',
      category: 'Aceites y Lubricantes',
      sku: 'ACE-2050',
      costUsd: 5.2,
      priceUsd: 9,
      stock: 3,
      minStock: 5,
      imageDataUrl: makeDemoSvgDataUrl(
        '#1C1917',
        '#44403C',
        '#F59E0B',
        '<path d="M34 14h24v12l16 18v34a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8V44l16-18Z"/><path d="M46 46c-8 10-12 15-12 20a12 12 0 0 0 24 0c0-5-4-10-12-20Z" fill="#F59E0B"/>',
        'ACEITE 20W-50',
      ),
    },
    {
      name: 'Guantes con Protección Nudillos',
      category: 'Guantes',
      sku: 'GUA-PRO',
      costUsd: 8,
      priceUsd: 15,
      stock: 8,
      minStock: 3,
      imageDataUrl: makeDemoSvgDataUrl(
        '#1E1B4B',
        '#312E81',
        '#FB923C',
        '<path d="M26 84V44a6 6 0 0 1 12 0v12M38 44V20a6 6 0 0 1 12 0v32M50 48V18a6 6 0 0 1 12 0v34M62 50V28a6 6 0 0 1 12 0v32c0 18-10 24-24 24H38c-8 0-12-6-12-14"/>',
        'GUANTES PRO',
      ),
    },
    {
      name: 'Cadena 428H Reforzada Dorada',
      category: 'Repuestos',
      sku: 'CAD-428H',
      costUsd: 9.5,
      priceUsd: 16.5,
      stock: 5,
      minStock: 2,
      imageDataUrl: makeDemoSvgDataUrl(
        '#172554',
        '#1E3A8A',
        '#EAB308',
        '<rect x="14" y="34" width="32" height="24" rx="12"/><rect x="50" y="34" width="32" height="24" rx="12"/><path d="M36 46h24"/>',
        'CADENA 428H',
      ),
    },
    {
      name: 'Candado de Disco con Alarma',
      category: 'Seguridad',
      sku: 'SEG-ALM',
      costUsd: 10,
      priceUsd: 18,
      stock: 2,
      minStock: 3,
      imageDataUrl: makeDemoSvgDataUrl(
        '#3F1D1D',
        '#7F1D1D',
        '#F97316',
        '<rect x="20" y="42" width="56" height="42" rx="10"/><path d="M32 42V30a16 16 0 0 1 32 0v12"/><circle cx="48" cy="63" r="6" fill="#F8FAFC"/>',
        'CANDADO DISCO',
      ),
    },
  ];

  let count = 0;
  for (const item of demoItems) {
    await createProduct(item);
    count += 1;
  }
  return count;
}
