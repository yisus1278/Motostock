import { describe, expect, it } from 'vitest';
import {
  formatBs,
  formatUsd,
  parseNonNegativeInt,
  parsePositiveNumber,
  round2,
  usdToBs,
} from '../currency';
import {
  calculateMarginPercent,
  calculateUnitProfit,
  computeCartTotals,
  computeInventorySummary,
  getStockStatus,
} from '../pricing';
import { buildPagoMovilCopyText, buildReceiptText, formatFolio } from '../receipt';
import type { Product, Sale } from '../types';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    name: 'Casco Integral',
    category: 'Cascos',
    costUsd: 20,
    priceUsd: 35,
    stock: 5,
    minStock: 2,
    active: true,
    createdAt: '2026-12-29T12:00:00.000Z',
    updatedAt: '2026-12-29T12:00:00.000Z',
    ...overrides,
  };
}

describe('currency', () => {
  it('rounds safely and converts USD to Bs', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(usdToBs(10, 52.345)).toBe(523.45);
    expect(usdToBs(10, 0)).toBe(0);
  });

  it('formats USD and Bs for Venezuela', () => {
    expect(formatUsd(15)).toBe('$15.00');
    expect(formatUsd(-3.5)).toBe('-$3.50');
    expect(formatBs(1250.5)).toMatch(/Bs\.\s*1\.250,50/);
  });

  it('parses locale numbers with comma or dot', () => {
    expect(parsePositiveNumber('12,50')).toBe(12.5);
    expect(parsePositiveNumber('12.50')).toBe(12.5);
    expect(parsePositiveNumber('1.250,50')).toBe(1250.5);
    expect(parsePositiveNumber('0')).toBeNull();
    expect(parsePositiveNumber('-5')).toBeNull();
    expect(parseNonNegativeInt('0')).toBe(0);
    expect(parseNonNegativeInt('3.5')).toBeNull();
  });
});

describe('pricing & inventory math', () => {
  it('computes profit, margin and stock status', () => {
    expect(calculateUnitProfit(35, 20)).toBe(15);
    expect(calculateMarginPercent(40, 20)).toBe(50);
    expect(calculateMarginPercent(0, 10)).toBe(0);
    expect(getStockStatus(0, 2)).toBe('out');
    expect(getStockStatus(2, 2)).toBe('low');
    expect(getStockStatus(3, 2)).toBe('ok');
  });

  it('computes cart totals accurately', () => {
    const p1 = makeProduct({ id: 'p1', costUsd: 10, priceUsd: 18 });
    const p2 = makeProduct({ id: 'p2', costUsd: 5.25, priceUsd: 9.5 });
    const totals = computeCartTotals(
      [
        { product: p1, qty: 2 },
        { product: p2, qty: 1 },
      ],
      60,
    );

    expect(totals.itemCount).toBe(3);
    expect(totals.totalUsd).toBe(45.5);
    expect(totals.totalCostUsd).toBe(25.25);
    expect(totals.totalProfitUsd).toBe(20.25);
    expect(totals.totalBs).toBe(2730);
  });

  it('summarizes active inventory only', () => {
    const summary = computeInventorySummary([
      makeProduct({ id: 'a', stock: 5, minStock: 2, costUsd: 10, priceUsd: 20 }),
      makeProduct({ id: 'b', stock: 1, minStock: 2, costUsd: 5, priceUsd: 10 }),
      makeProduct({ id: 'c', stock: 0, minStock: 2, costUsd: 8, priceUsd: 15 }),
      makeProduct({ id: 'd', stock: 10, active: false, costUsd: 100, priceUsd: 200 }),
    ]);

    expect(summary.totalProducts).toBe(3);
    expect(summary.totalUnits).toBe(6);
    expect(summary.lowStockCount).toBe(1);
    expect(summary.outOfStockCount).toBe(1);
    expect(summary.costValueUsd).toBe(55);
    expect(summary.retailValueUsd).toBe(110);
  });
});

describe('receipt formatting', () => {
  it('builds readable WhatsApp receipt and Pago Móvil copy text', () => {
    const sale: Sale = {
      id: 'sale-1',
      folio: 7,
      status: 'COMPLETED',
      items: [
        {
          productId: 'p1',
          name: 'Bombillo LED H4',
          qty: 2,
          unitPriceUsd: 12,
          unitCostUsd: 6,
          subtotalUsd: 24,
          subtotalCostUsd: 12,
          profitUsd: 12,
        },
      ],
      bcvRate: 50,
      totalUsd: 24,
      totalCostUsd: 12,
      totalProfitUsd: 12,
      totalBs: 1200,
      paymentMethod: 'pago_movil',
      paymentReference: '984312',
      createdAt: '2026-12-29T18:00:00.000Z',
    };

    const receipt = buildReceiptText(sale, 'MotoTia');
    expect(formatFolio(7)).toBe('#0007');
    expect(receipt).toContain('*MotoTia*');
    expect(receipt).toContain('2x Bombillo LED H4');
    expect(receipt).toContain('$24.00');
    expect(receipt).toContain('Pago Móvil');
    expect(receipt).toContain('Ref.: 984312');

    const pmText = buildPagoMovilCopyText(
      {
        bank: 'Banesco (0134)',
        phone: '0414-1234567',
        idNumber: 'V-12345678',
        holderName: 'Tienda MotoTia',
      },
      1200,
    );
    expect(pmText).toContain('Banesco (0134)');
    expect(pmText).toContain('0414-1234567');
    expect(pmText).toMatch(/1\.200,00/);
  });
});
