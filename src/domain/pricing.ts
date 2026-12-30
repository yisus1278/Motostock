import { round2, usdToBs } from './currency';
import type { CartItem, Product } from './types';

export type StockStatus = 'out' | 'low' | 'ok';

export function getStockStatus(stock: number, minStock: number): StockStatus {
  if (stock <= 0) return 'out';
  if (stock <= minStock) return 'low';
  return 'ok';
}

export function calculateUnitProfit(priceUsd: number, costUsd: number): number {
  return round2(priceUsd - costUsd);
}

/**
 * Margin percentage over sale price: ((price - cost) / price) * 100.
 */
export function calculateMarginPercent(priceUsd: number, costUsd: number): number {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return 0;
  return round2(((priceUsd - costUsd) / priceUsd) * 100);
}

export interface CartTotals {
  itemCount: number;
  totalUsd: number;
  totalCostUsd: number;
  totalProfitUsd: number;
  totalBs: number;
}

export function computeCartTotals(
  items: readonly CartItem[],
  bcvRate: number,
): CartTotals {
  let itemCount = 0;
  let totalUsd = 0;
  let totalCostUsd = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.qty));
    itemCount += qty;
    totalUsd += item.product.priceUsd * qty;
    totalCostUsd += item.product.costUsd * qty;
  }

  const roundedTotalUsd = round2(totalUsd);
  const roundedCostUsd = round2(totalCostUsd);
  const totalProfitUsd = round2(roundedTotalUsd - roundedCostUsd);
  const totalBs = usdToBs(roundedTotalUsd, bcvRate);

  return {
    itemCount,
    totalUsd: roundedTotalUsd,
    totalCostUsd: roundedCostUsd,
    totalProfitUsd,
    totalBs,
  };
}

export function computeInventorySummary(products: readonly Product[]): {
  totalProducts: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  costValueUsd: number;
  retailValueUsd: number;
} {
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let costValueUsd = 0;
  let retailValueUsd = 0;

  for (const product of products) {
    if (!product.active) continue;
    totalUnits += Math.max(0, product.stock);
    costValueUsd += Math.max(0, product.stock) * product.costUsd;
    retailValueUsd += Math.max(0, product.stock) * product.priceUsd;
    const status = getStockStatus(product.stock, product.minStock);
    if (status === 'out') outOfStockCount += 1;
    else if (status === 'low') lowStockCount += 1;
  }

  return {
    totalProducts: products.filter((p) => p.active).length,
    totalUnits,
    lowStockCount,
    outOfStockCount,
    costValueUsd: round2(costValueUsd),
    retailValueUsd: round2(retailValueUsd),
  };
}
