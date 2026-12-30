import { useMemo, useState } from 'react';
import { ChevronRight, ReceiptText } from 'lucide-react';
import { formatBs, formatUsd } from '../domain/currency';
import { formatFolio, formatShortDateTime } from '../domain/receipt';
import { PAYMENT_METHODS, getPaymentMethodMeta, type PaymentMethod, type Sale } from '../domain/types';

interface SalesViewProps {
  sales: readonly Sale[];
  onSelectSale: (sale: Sale) => void;
}

type DateRange = 'today' | 'yesterday' | '7d' | 'all';

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function SalesView({ sales, onSelectSale }: SalesViewProps) {
  const [range, setRange] = useState<DateRange>('today');

  const filteredSales = useMemo(() => {
    const now = new Date();
    const todayStart = startOfDay(now).getTime();
    const yesterdayStart = todayStart - 86_400_000;
    const sevenDaysStart = todayStart - 6 * 86_400_000;

    return sales.filter((sale) => {
      if (range === 'all') return true;
      const t = new Date(sale.createdAt).getTime();
      if (range === 'today') return t >= todayStart;
      if (range === 'yesterday') return t >= yesterdayStart && t < todayStart;
      return t >= sevenDaysStart;
    });
  }, [sales, range]);

  const metrics = useMemo(() => {
    let totalUsd = 0;
    let totalBs = 0;
    let totalProfitUsd = 0;
    let completedCount = 0;
    const byMethod = new Map<PaymentMethod, { usd: number; bs: number; count: number }>();

    for (const sale of filteredSales) {
      if (sale.status !== 'COMPLETED') continue;
      completedCount += 1;
      totalUsd += sale.totalUsd;
      totalBs += sale.totalBs;
      totalProfitUsd += sale.totalProfitUsd;

      const prev = byMethod.get(sale.paymentMethod) ?? { usd: 0, bs: 0, count: 0 };
      byMethod.set(sale.paymentMethod, {
        usd: prev.usd + sale.totalUsd,
        bs: prev.bs + sale.totalBs,
        count: prev.count + 1,
      });
    }

    return { totalUsd, totalBs, totalProfitUsd, completedCount, byMethod };
  }, [filteredSales]);

  const rangeLabels: { id: DateRange; label: string }[] = [
    { id: 'today', label: 'Hoy' },
    { id: 'yesterday', label: 'Ayer' },
    { id: '7d', label: '7 días' },
    { id: 'all', label: 'Todo' },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ventas y ganancias</h1>
          <p className="page-subtitle">
            Resumen de caja por período y método de pago
          </p>
        </div>
      </div>

      <div className="chip-row" role="group" aria-label="Filtrar ventas por fecha">
        {rangeLabels.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className="chip"
            aria-pressed={range === opt.id}
            onClick={() => setRange(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="kpi-grid-2">
        <div className="kpi-card">
          <span className="kpi-label">Total vendido</span>
          <span className="kpi-value">{formatUsd(metrics.totalUsd)}</span>
          <span className="kpi-sub">{formatBs(metrics.totalBs)}</span>
        </div>
        <div className="kpi-card success">
          <span className="kpi-label">Ganancia neta</span>
          <span className="kpi-value" style={{ color: 'var(--color-success)' }}>
            {formatUsd(metrics.totalProfitUsd)}
          </span>
          <span className="kpi-sub">
            {metrics.completedCount}{' '}
            {metrics.completedCount === 1 ? 'venta' : 'ventas'}
          </span>
        </div>
      </div>

      {metrics.byMethod.size > 0 && (
        <section className="card">
          <h2 style={{ margin: '0 0 0.5rem', fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
            Desglose por método de pago
          </h2>
          {PAYMENT_METHODS.filter((m) => metrics.byMethod.has(m.id)).map((method) => {
            const entry = metrics.byMethod.get(method.id)!;
            return (
              <div key={method.id} className="breakdown-row">
                <div>
                  <strong>{method.label}</strong>
                  <span style={{ color: 'var(--color-text-subtle)', marginInlineStart: '0.4rem', fontSize: 'var(--text-xs)' }}>
                    ({entry.count})
                  </span>
                </div>
                <div className="tabular" style={{ textAlign: 'end' }}>
                  <div style={{ fontWeight: 700 }}>{formatUsd(entry.usd)}</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                    {formatBs(entry.bs)}
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {filteredSales.length === 0 ? (
        <div className="empty-state">
          <ReceiptText size={38} color="var(--color-text-subtle)" aria-hidden="true" />
          <h2>Sin ventas en este período</h2>
          <p>
            Cuando confirmes un cobro en Caja aparecerá aquí con su ganancia y comprobante.
          </p>
        </div>
      ) : (
        <ul className="list-stack">
          {filteredSales.map((sale) => {
            const pm = getPaymentMethodMeta(sale.paymentMethod);
            const itemCount = sale.items.reduce((sum, i) => sum + i.qty, 0);
            return (
              <li key={sale.id}>
                <button
                  type="button"
                  className={`sale-row${sale.status === 'VOIDED' ? ' voided' : ''}`}
                  onClick={() => onSelectSale(sale)}
                >
                  <div style={{ minInlineSize: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <strong className="tabular">{formatFolio(sale.folio)}</strong>
                      <span
                        className={`badge ${sale.status === 'COMPLETED' ? 'badge-ok' : 'badge-out'}`}
                      >
                        {sale.status === 'COMPLETED' ? pm.shortLabel : 'Anulada'}
                      </span>
                    </div>
                    <div className="inv-meta" style={{ marginTop: '0.2rem' }}>
                      <span>{itemCount} {itemCount === 1 ? 'artículo' : 'artículos'}</span>
                      <span>· {formatShortDateTime(sale.createdAt)}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                    <div className="tabular" style={{ textAlign: 'end' }}>
                      <div style={{ fontWeight: 800, fontSize: 'var(--text-base)' }}>
                        {formatUsd(sale.totalUsd)}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary-text)', fontWeight: 600 }}>
                        {formatBs(sale.totalBs)}
                      </div>
                    </div>
                    <ChevronRight size={18} color="var(--color-text-subtle)" aria-hidden="true" />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
