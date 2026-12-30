import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  Package,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { formatBs, formatUsd, usdToBs } from '../domain/currency';
import { computeInventorySummary, getStockStatus } from '../domain/pricing';
import { formatShortDateTime } from '../domain/receipt';
import type { Product, StockMovement } from '../domain/types';

interface InventoryViewProps {
  products: readonly Product[];
  movements: readonly StockMovement[];
  bcvRate: number;
  onNewProduct: () => void;
  onEditProduct: (product: Product) => void;
  onAdjustStock: (product: Product) => void;
  onArchiveProduct: (product: Product) => Promise<void>;
}

type StockFilter = 'all' | 'low' | 'out';

export function InventoryView({
  products,
  movements,
  bcvRate,
  onNewProduct,
  onEditProduct,
  onAdjustStock,
  onArchiveProduct,
}: InventoryViewProps) {
  const [tab, setTab] = useState<'products' | 'kardex'>('products');
  const [query, setQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');

  const activeProducts = useMemo(
    () => products.filter((p) => p.active),
    [products],
  );
  const summary = useMemo(
    () => computeInventorySummary(activeProducts),
    [activeProducts],
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeProducts.filter((product) => {
      const status = getStockStatus(product.stock, product.minStock);
      if (stockFilter === 'low' && status === 'ok') return false;
      if (stockFilter === 'out' && status !== 'out') return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        (product.sku?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeProducts, query, stockFilter]);

  const alertCount = summary.lowStockCount + summary.outOfStockCount;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventario</h1>
          <p className="page-subtitle">
            Stock, alertas y entradas/salidas
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onNewProduct}
        >
          <Plus size={17} aria-hidden="true" />
          Producto
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Productos</span>
          <span className="kpi-value">{summary.totalProducts}</span>
          <span className="kpi-sub">{summary.totalUnits} und.</span>
        </div>
        <button
          type="button"
          className={`kpi-card clickable${alertCount > 0 ? ' warn' : ''}`}
          onClick={() => {
            setTab('products');
            setStockFilter((prev) => (prev === 'low' ? 'all' : 'low'));
          }}
        >
          <span className="kpi-label">Alertas</span>
          <span
            className="kpi-value"
            style={{ color: alertCount > 0 ? 'var(--color-warning)' : undefined }}
          >
            {alertCount}
          </span>
          <span className="kpi-sub">
            {summary.outOfStockCount} agot.
          </span>
        </button>
        <div className="kpi-card">
          <span className="kpi-label">Valor venta</span>
          <span className="kpi-value" style={{ fontSize: '1rem' }}>
            {formatUsd(summary.retailValueUsd)}
          </span>
          <span className="kpi-sub">
            Costo {formatUsd(summary.costValueUsd)}
          </span>
        </div>
      </div>

      <div className="segmented" role="group" aria-label="Sección de inventario">
        <button
          type="button"
          className="segmented-btn"
          aria-pressed={tab === 'products'}
          onClick={() => setTab('products')}
        >
          Productos ({activeProducts.length})
        </button>
        <button
          type="button"
          className="segmented-btn"
          aria-pressed={tab === 'kardex'}
          onClick={() => setTab('kardex')}
        >
          Movimientos ({movements.length})
        </button>
      </div>

      {tab === 'products' ? (
        <>
          <search>
            <div className="search-box">
              <Search size={18} className="search-icon" aria-hidden="true" />
              <label htmlFor="inv-search" className="visually-hidden">
                Buscar producto en inventario
              </label>
              <input
                id="inv-search"
                className="search-input"
                type="search"
                placeholder="Buscar por nombre, categoría o código..."
                value={query}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Limpiar búsqueda"
                  onClick={() => setQuery('')}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              )}
            </div>
          </search>

          <div className="chip-row" role="group" aria-label="Filtrar por nivel de stock">
            <button
              type="button"
              className="chip"
              aria-pressed={stockFilter === 'all'}
              onClick={() => setStockFilter('all')}
            >
              Todos ({activeProducts.length})
            </button>
            <button
              type="button"
              className="chip chip-warn"
              aria-pressed={stockFilter === 'low'}
              onClick={() => setStockFilter('low')}
            >
              <AlertTriangle size={13} aria-hidden="true" />
              Stock bajo o agotado ({alertCount})
            </button>
            <button
              type="button"
              className="chip chip-warn"
              aria-pressed={stockFilter === 'out'}
              onClick={() => setStockFilter('out')}
            >
              Agotados ({summary.outOfStockCount})
            </button>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="empty-state">
              <Package size={36} color="var(--color-text-subtle)" aria-hidden="true" />
              <h2>No hay productos en esta vista</h2>
              <p>Cambia el filtro o agrega un nuevo accesorio.</p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onNewProduct}
              >
                <Plus size={16} aria-hidden="true" />
                Agregar producto
              </button>
            </div>
          ) : (
            <ul className="list-stack">
              {filteredProducts.map((product) => {
                const status = getStockStatus(product.stock, product.minStock);
                const profit = product.priceUsd - product.costUsd;
                return (
                  <li key={product.id} className="inv-row">
                    <div className="inv-row-main">
                      {product.imageDataUrl ? (
                        <img
                          src={product.imageDataUrl}
                          alt={product.name}
                          className="inv-thumb"
                          loading="lazy"
                        />
                      ) : (
                        <div className="inv-thumb">
                          <Package size={24} aria-hidden="true" />
                        </div>
                      )}
                      <div className="inv-info">
                        <h2 className="inv-title">{product.name}</h2>
                        <div className="inv-meta">
                          <span>{product.category}</span>
                          {product.sku && <span>· {product.sku}</span>}
                        </div>
                        <div className="inv-meta tabular">
                          <strong style={{ color: 'var(--color-text)' }}>
                            {formatUsd(product.priceUsd)}
                          </strong>
                          {bcvRate > 0 && (
                            <span>({formatBs(usdToBs(product.priceUsd, bcvRate))})</span>
                          )}
                          <span style={{ color: 'var(--color-success)' }}>
                            +{formatUsd(profit)} gan.
                          </span>
                        </div>
                        <div className="inv-meta">
                          <span
                            className={`badge ${
                              status === 'out'
                                ? 'badge-out'
                                : status === 'low'
                                  ? 'badge-low'
                                  : 'badge-ok'
                            }`}
                          >
                            {status === 'out'
                              ? 'Agotado'
                              : status === 'low'
                                ? `Stock bajo: ${product.stock}`
                                : `Stock: ${product.stock}`}
                          </span>
                          <span>Mín: {product.minStock}</span>
                        </div>
                      </div>
                    </div>
                    <div className="inv-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onAdjustStock(product)}
                      >
                        <ArrowUpDown size={15} aria-hidden="true" />
                        + / - Stock
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-label={`Editar ${product.name}`}
                        onClick={() => onEditProduct(product)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        aria-label={`Archivar ${product.name}`}
                        onClick={() => {
                          if (
                            window.confirm(
                              `¿Archivar "${product.name}"? Ya no aparecerá en Caja ni Stock, pero se conserva en el historial de ventas.`,
                            )
                          ) {
                            void onArchiveProduct(product);
                          }
                        }}
                      >
                        <Archive size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : movements.length === 0 ? (
        <div className="empty-state">
          <ArrowUpDown size={36} color="var(--color-text-subtle)" aria-hidden="true" />
          <h2>Sin movimientos registrados</h2>
          <p>
            Cada venta, anulación, entrada o salida de mercancía quedará registrada aquí automáticamente.
          </p>
        </div>
      ) : (
        <ul className="list-stack">
          {movements.slice(0, 80).map((mov) => {
            const isPositive = mov.quantityDelta >= 0;
            return (
              <li key={mov.id} className="card" style={{ padding: '0.8rem 1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ minInlineSize: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                      {mov.productName}
                    </div>
                    <div className="inv-meta">
                      <span>{mov.reason}</span>
                      <span>· {formatShortDateTime(mov.createdAt)}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'end', flexShrink: 0 }}>
                    <span
                      className={`badge ${isPositive ? 'badge-ok' : 'badge-out'} tabular`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft size={12} aria-hidden="true" />
                      ) : (
                        <ArrowUpRight size={12} aria-hidden="true" />
                      )}
                      {isPositive ? `+${mov.quantityDelta}` : mov.quantityDelta}
                    </span>
                    <div className="kpi-sub" style={{ marginTop: '0.15rem' }}>
                      {mov.previousStock} → {mov.newStock}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
