import { describe, expect, it } from 'vitest';
import {
  parseDolarApiResponse,
  parseDolarVzlaResponse,
} from '../bcvService';
import { validateBackupPayload } from '../backupService';
import { createDefaultSettings } from '../../db/database';

describe('bcvService parsers', () => {
  it('parses DolarApi official response', () => {
    const parsed = parseDolarApiResponse({
      fuente: 'oficial',
      nombre: 'Oficial',
      promedio: 58.4321,
      fechaActualizacion: '2026-12-29T14:00:00.000Z',
    });

    expect(parsed).toEqual({
      rate: 58.4321,
      updatedAt: '2026-12-29T14:00:00.000Z',
      source: 'DolarApi (BCV)',
    });
  });

  it('rejects invalid DolarApi responses', () => {
    expect(parseDolarApiResponse(null)).toBeNull();
    expect(parseDolarApiResponse({ promedio: 0 })).toBeNull();
    expect(parseDolarApiResponse({ promedio: 'invalid' })).toBeNull();
  });

  it('parses DolarVZLA nested and flat shapes', () => {
    const nested = parseDolarVzlaResponse({
      current: { usd: 59.12, date: '2026-12-29' },
    });
    expect(nested?.rate).toBe(59.12);
    expect(nested?.updatedAt).toBe('2026-12-29');

    const flat = parseDolarVzlaResponse({
      rate: '60,25',
      updatedAt: '2026-12-29T10:00:00Z',
    });
    expect(flat?.rate).toBe(60.25);
  });
});

describe('backupService validation', () => {
  it('accepts a valid MotoTia v1 backup payload', () => {
    const valid = {
      app: 'MotoTia',
      version: 1,
      exportedAt: '2026-12-29T12:00:00.000Z',
      data: {
        products: [
          {
            id: 'p1',
            name: 'Aceite 20W-50',
            category: 'Aceites y Lubricantes',
            costUsd: 5,
            priceUsd: 9,
            stock: 4,
            minStock: 2,
            active: true,
            createdAt: '2026-12-29T12:00:00.000Z',
            updatedAt: '2026-12-29T12:00:00.000Z',
          },
        ],
        stockMovements: [],
        sales: [],
        settings: createDefaultSettings(),
      },
    };

    const result = validateBackupPayload(valid);
    expect(result.data.products).toHaveLength(1);
  });

  it('rejects incompatible or malformed backups', () => {
    expect(() => validateBackupPayload({})).toThrow();
    expect(() =>
      validateBackupPayload({ app: 'Other', version: 1, data: {} }),
    ).toThrow();
    expect(() =>
      validateBackupPayload({
        app: 'MotoTia',
        version: 1,
        data: {
          products: [{ bad: true }],
          stockMovements: [],
          sales: [],
          settings: createDefaultSettings(),
        },
      }),
    ).toThrow();
  });
});
