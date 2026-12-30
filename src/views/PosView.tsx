import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { formatBs, formatUsd, usdToBs } from '../domain/currency';
import { computeCartTotals, getStockStatus } from '../domain/pricing';
import type { CartItem, Product } from '../domain/types';

interface PosViewProps {
  products: readonly Product[];
  categories: readonly string[];
  bcvRate: number;
  cart: Record<string, number>;
  onAddToCart: (product: Product) => void;
  onUpdateQty: (productId: string, nextQty: number) => void;
  onOpenCheckout: () => void;
  onOpenNewProduct: () => void;
  onLoadDemo: () => Promise<void>;
  onOpenBcvModal: () => void;
}

export function PosView({
  products,
  categories,
  bcvRate,
  cart,
  onAddToCart,
  onUpdateQty,
  onOpenCheckout,
  onOpenNewProduct,
  onLoadDemo,
  onOpenBcvModal,
}: PosViewProps) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [loadingDemo, setLoadingDemo] = useState(false);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active),
    [products],
  );

  const availableCategories = useMemo(() => {
    const used = new Set(activeProducts.map((p) => p.category));
    const ordered = categories.filter((c) => used.has(c));
    for (const c of used) {
      if (!ordered.includes(c)) ordered.push(c);
    }
    return ['Todas', ...ordered];
  }, [activeProducts, categories]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeProducts.filter((product) => {
      if (selectedCategory !== 'Todas' && product.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        (product.sku?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeProducts, query, selectedCategory]);

  const cartItems: CartItem[] = useMemo(() => {
    const map = new Map(activeProducts.map((p) => [p.id, p]));
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([productId, qty]) => {
        const product = map.get(productId);
        return product ? { product, qty } : null;
      })
      .filter((item): item is CartItem => item !== null);
  }, [activeProducts, cart]);

  const totals = computeCartTotals(cartItems, bcvRate);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Caja rápida</h1>
          <p className="page-subtitle">
            Toca un producto para agregarlo al cobro
          </p>
        </div>
      </div>

      {bcvRate <= 0 && (
        <div
          className="alert-banner"
          style={{ alignItems: 'center', justifyContent: 'space-between' }}
        >
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              Tasa BCV sin configurar. Actualízala para ver precios en Bs. y cobrar.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={onOpenBcvModal}
          >
            Tasa
          </button>
        </div>
      )}

      {activeProducts.length === 0 ? (
        <section className="empty-state">
          <Package size={40} color="var(--color-primary)" aria-hidden="true" />
          <h2>Aún no hay productos</h2>
          <p>
            Agrega tu primer accesorio con foto o carga 6 productos de ejemplo para probar la caja enseguida.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={onOpenNewProduct}
          >
            <Plus size={18} aria-hidden="true" />
            Agregar primer producto
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            disabled={loadingDemo}
            onClick={async () => {
              setLoadingDemo(true);
              try {
                await onLoadDemo();
              } finally {
                setLoadingDemo(false);
              }
            }}
          >
            <Sparkles size={18} aria-hidden="true" />
            {loadingDemo ? 'Cargando ejemplo...' : 'Cargar accesorios de ejemplo'}
          </button>
        </section>
      ) : (
        <>
          <search>
            <div className="search-box">
              <Search size={18} className="search-icon" aria-hidden="true" />
              <label htmlFor="pos-search" className="visually-hidden">
                Buscar producto por nombre, categoría o código
              </label>
              <input
                id="pos-search"
                className="search-input"
                type="search"
                placeholder="Buscar casco, luz, aceite, código..."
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

          {availableCategories.length > 2 && (
            <div className="chip-row" role="group" aria-label="Filtrar por categoría">
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className="chip"
                  aria-pressed={selectedCategory === cat}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {filteredProducts.length === 0 ? (
            <div className="empty-state">
              <h2>Sin coincidencias</h2>
              <p>No encontramos accesorios con ese filtro o búsqueda.</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setQuery('');
                  setSelectedCategory('Todas');
                }}
              >
                Ver todos
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {filteredProducts.map((product) => {
                const status = getStockStatus(product.stock, product.minStock);
                const qtyInCart = cart[product.id] ?? 0;
                const isOut = status === 'out';
                const priceBs = usdToBs(product.priceUsd, bcvRate);

                return (
                  <article
                    key={product.id}
                    className={`pos-card${qtyInCart > 0 ? ' in-cart' : ''}${isOut ? ' out-of-stock' : ''}`}
                  >
                    <button
                      type="button"
                      className="pos-card-trigger"
                      disabled={isOut || qtyInCart >= product.stock}
                      onClick={() => onAddToCart(product)}
                      aria-label={
                        isOut
                          ? `${product.name}, agotado`
                          : `Agregar ${product.name}, ${formatUsd(product.priceUsd)}, ${product.stock} en stock`
                      }
                    >
                      <div className="pos-image-wrap">
                        {product.imageDataUrl ? (
                          <img
                            src={product.imageDataUrl}
                            alt={product.name}
                            className="pos-image"
                            loading="lazy"
                          />
                        ) : (
                          <div className="pos-image-placeholder">
                            <Package size={30} aria-hidden="true" />
                            <span>Sin foto</span>
                          </div>
                        )}
                        <div className="pos-stock-overlay">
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
                              : `${product.stock} und.`}
                          </span>
                        </div>
                        {qtyInCart > 0 && (
                          <div className="pos-qty-overlay" aria-hidden="true">
                            {qtyInCart}
                          </div>
                        )}
                      </div>
                      <div className="pos-card-body">
                        <span className="pos-card-cat">{product.category}</span>
                        <h2 className="pos-card-title">{product.name}</h2>
                        <div className="pos-card-prices">
                          <span className="price-usd">
                            {formatUsd(product.priceUsd)}
                          </span>
                          <span className="price-bs">
                            {bcvRate > 0 ? formatBs(priceBs) : 'Tasa BCV pendiente'}
                          </span>
                        </div>
                      </div>
                    </button>

                    {qtyInCart > 0 && (
                      <div className="pos-card-stepper">
                        <button
                          type="button"
                          className="stepper-btn"
                          aria-label={`Restar ${product.name}`}
                          onClick={() => onUpdateQty(product.id, qtyInCart - 1)}
                        >
                          <Minus size={16} aria-hidden="true" />
                        </button>
                        <span className="stepper-qty">{qtyInCart}</span>
                        <button
                          type="button"
                          className="stepper-btn"
                          aria-label={`Sumar ${product.name}`}
                          disabled={qtyInCart >= product.stock}
                          onClick={() => onUpdateQty(product.id, qtyInCart + 1)}
                        >
                          <Plus size={16} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {totals.itemCount > 0 && (
        <div className="cart-bar-wrap">
          <button
            type="button"
            className="cart-bar"
            onClick={onOpenCheckout}
          >
            <div className="cart-bar-left">
              <span className="cart-count-pill">{totals.itemCount}</span>
              <div className="cart-totals">
                <span className="cart-total-usd">
                  {formatUsd(totals.totalUsd)}
                </span>
                <span className="cart-total-bs">
                  {bcvRate > 0 ? formatBs(totals.totalBs) : 'Sin tasa BCV'}
                </span>
              </div>
            </div>
            <span className="cart-cta">
              <ShoppingBag size={17} aria-hidden="true" />
              Cobrar
            </span>
          </button>
        </div>
      )}
    </>
  );
}
