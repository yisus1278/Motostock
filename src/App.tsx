import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Package,
  ReceiptText,
  RefreshCw,
  Settings,
  ShoppingCart,
} from 'lucide-react';
import { BcvRateModal } from './components/BcvRateModal';
import { CheckoutModal } from './components/CheckoutModal';
import { ProductFormModal } from './components/ProductFormModal';
import { SaleDetailModal } from './components/SaleDetailModal';
import { StockMovementModal } from './components/StockMovementModal';
import { ToastProvider, useToast } from './components/ToastRegion';
import {
  createDefaultSettings,
  db,
  ensureDefaultSettings,
} from './db/database';
import {
  adjustStock,
  archiveProduct,
  createProduct,
  recordSale,
  seedDemoProducts,
  updateBcvRateSetting,
  updateProduct,
  updateStoreSettings,
  voidSale,
} from './db/repositories';
import { formatRate } from './domain/currency';
import { computeInventorySummary } from './domain/pricing';
import { formatFolio } from './domain/receipt';
import type {
  CartItem,
  PagoMovilInfo,
  PaymentMethod,
  Product,
  ProductInput,
  Sale,
} from './domain/types';
import { fetchLiveBcvRate } from './services/bcvService';
import { InventoryView } from './views/InventoryView';
import { PosView } from './views/PosView';
import { SalesView } from './views/SalesView';
import {
  SettingsView,
  type BeforeInstallPromptEvent,
} from './views/SettingsView';

type TabId = 'pos' | 'inventory' | 'sales' | 'settings';

const TAB_TITLES: Record<TabId, string> = {
  pos: 'Caja | MotoTia',
  inventory: 'Inventario | MotoTia',
  sales: 'Ventas | MotoTia',
  settings: 'Ajustes | MotoTia',
};

function MotoTiaApp() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<TabId>('pos');
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [isSyncingBcv, setIsSyncingBcv] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [bcvModalOpen, setBcvModalOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  const settingsData = useLiveQuery(() => db.settings.get('app'), []);
  const products = useLiveQuery(() => db.products.orderBy('name').toArray(), []) ?? [];
  const sales =
    useLiveQuery(() => db.sales.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const movements =
    useLiveQuery(
      () => db.stockMovements.orderBy('createdAt').reverse().toArray(),
      [],
    ) ?? [];

  const settings = settingsData ?? createDefaultSettings();
  const didInitRef = useRef(false);

  useEffect(() => {
    document.title = TAB_TITLES[activeTab];
  }, [activeTab]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const syncBcvRate = useCallback(
    async (silent = false) => {
      if (!navigator.onLine) {
        if (!silent) {
          showToast('Sin conexión: no se pudo actualizar la tasa BCV.', 'warning');
        }
        return;
      }
      setIsSyncingBcv(true);
      try {
        const result = await fetchLiveBcvRate();
        await updateBcvRateSetting({
          rate: result.rate,
          source: 'auto',
          providerName: result.source,
          updatedAt: result.updatedAt,
        });
        if (!silent) {
          showToast(`Tasa BCV actualizada: ${formatRate(result.rate)}`, 'success');
        }
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error
              ? err.message
              : 'No se pudo consultar la tasa BCV.',
            'error',
          );
        }
      } finally {
        setIsSyncingBcv(false);
      }
    },
    [showToast],
  );

  // Initialize default settings and auto-sync BCV once per app open if needed
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    void (async () => {
      const current = await ensureDefaultSettings();
      const todayKey = new Date().toISOString().slice(0, 10);
      const lastFetchedDay = current.bcvFetchedAt?.slice(0, 10);
      if (
        navigator.onLine &&
        (current.bcvRate <= 0 ||
          (current.bcvRateSource === 'auto' && lastFetchedDay !== todayKey))
      ) {
        await syncBcvRate(true);
      }
    })();
  }, [syncBcvRate]);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active),
    [products],
  );

  const inventorySummary = useMemo(
    () => computeInventorySummary(activeProducts),
    [activeProducts],
  );
  const lowStockBadge =
    inventorySummary.lowStockCount + inventorySummary.outOfStockCount;

  const cartItems: CartItem[] = useMemo(() => {
    const byId = new Map(activeProducts.map((p) => [p.id, p]));
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const product = byId.get(id);
        return product ? { product, qty } : null;
      })
      .filter((entry): entry is CartItem => entry !== null);
  }, [activeProducts, cart]);

  const handleAddToCart = (product: Product) => {
    setCart((prev) => {
      const current = prev[product.id] ?? 0;
      if (current >= product.stock) return prev;
      return { ...prev, [product.id]: current + 1 };
    });
  };

  const handleUpdateCartQty = (productId: string, nextQty: number) => {
    const product = activeProducts.find((p) => p.id === productId);
    const maxStock = product?.stock ?? 0;
    setCart((prev) => {
      const next = { ...prev };
      if (nextQty <= 0) {
        delete next[productId];
      } else {
        next[productId] = Math.min(nextQty, maxStock);
      }
      return next;
    });
  };

  const handleSaveProduct = async (input: ProductInput, editingId?: string) => {
    if (editingId) {
      await updateProduct(editingId, input);
      showToast('Producto actualizado', 'success');
    } else {
      await createProduct(input);
      showToast('Producto agregado al inventario', 'success');
    }
  };

  const handleAdjustStock = async (params: {
    productId: string;
    type: 'IN' | 'OUT';
    quantity: number;
    reason: string;
    newCostUsd?: number;
  }) => {
    await adjustStock(params);
    showToast(
      params.type === 'IN' ? 'Entrada registrada' : 'Salida registrada',
      'success',
    );
  };

  const handleArchiveProduct = async (product: Product) => {
    await archiveProduct(product.id);
    setCart((prev) => {
      if (!(product.id in prev)) return prev;
      const next = { ...prev };
      delete next[product.id];
      return next;
    });
    showToast(`"${product.name}" archivado`, 'info');
  };

  const handleConfirmSale = async (params: {
    paymentMethod: PaymentMethod;
    paymentReference?: string;
    customerName?: string;
    notes?: string;
  }): Promise<Sale> => {
    const sale = await recordSale({
      cartItems,
      bcvRate: settings.bcvRate,
      ...params,
    });
    setCart({});
    return sale;
  };

  const handleVoidSale = async (saleId: string, reason: string) => {
    const voided = await voidSale(saleId, reason);
    showToast(`Venta ${formatFolio(voided.folio)} anulada · stock devuelto`, 'warning');
  };

  const handleSaveManualBcv = async (rate: number) => {
    await updateBcvRateSetting({
      rate,
      source: 'manual',
      providerName: 'Manual',
    });
    showToast(`Tasa manual guardada: ${formatRate(rate)}`, 'success');
  };

  const handleSaveStoreSettings = async (params: {
    storeName: string;
    pagoMovil: PagoMovilInfo;
    categories: string[];
  }) => {
    await updateStoreSettings(params);
  };

  const handleLoadDemo = async () => {
    const count = await seedDemoProducts();
    showToast(`${count} accesorios de ejemplo cargados`, 'success');
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === 'accepted') {
      setInstallPrompt(null);
      showToast('MotoTia instalada en tu teléfono', 'success');
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-block">
          <img
            src={`${import.meta.env.BASE_URL}icons/icon.svg`}
            alt=""
            className="brand-icon"
          />
          <div className="brand-meta">
            <span className="brand-name">{settings.storeName}</span>
            <span className="conn-status">
              <span
                className={`conn-dot${isOnline ? '' : ' offline'}`}
                aria-hidden="true"
              />
              {isOnline ? 'En línea · local' : 'Sin internet · offline'}
            </span>
          </div>
        </div>

        <button
          type="button"
          className={`bcv-pill${settings.bcvRate <= 0 ? ' missing' : ''}`}
          aria-label={`Tasa BCV: ${formatRate(settings.bcvRate)}. Toca para actualizar o ajustar.`}
          onClick={() => setBcvModalOpen(true)}
        >
          <span className="bcv-pill-label">BCV</span>
          <span className="bcv-pill-value">
            {settings.bcvRate > 0 ? formatRate(settings.bcvRate) : 'Configurar'}
          </span>
          <RefreshCw
            size={13}
            className={isSyncingBcv ? 'spin' : undefined}
            aria-hidden="true"
          />
        </button>
      </header>

      <main className="app-main">
        {activeTab === 'pos' && (
          <PosView
            products={products}
            categories={settings.categories}
            bcvRate={settings.bcvRate}
            cart={cart}
            onAddToCart={handleAddToCart}
            onUpdateQty={handleUpdateCartQty}
            onOpenCheckout={() => setCheckoutOpen(true)}
            onOpenNewProduct={() => {
              setEditingProduct(null);
              setProductModalOpen(true);
            }}
            onLoadDemo={handleLoadDemo}
            onOpenBcvModal={() => setBcvModalOpen(true)}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            products={products}
            movements={movements}
            bcvRate={settings.bcvRate}
            onNewProduct={() => {
              setEditingProduct(null);
              setProductModalOpen(true);
            }}
            onEditProduct={(product) => {
              setEditingProduct(product);
              setProductModalOpen(true);
            }}
            onAdjustStock={(product) => setStockProduct(product)}
            onArchiveProduct={handleArchiveProduct}
          />
        )}

        {activeTab === 'sales' && (
          <SalesView
            sales={sales}
            onSelectSale={(sale) => setSelectedSale(sale)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            isOnline={isOnline}
            isSyncingBcv={isSyncingBcv}
            installPrompt={installPrompt}
            onInstallPwa={handleInstallPwa}
            onOpenBcvModal={() => setBcvModalOpen(true)}
            onSyncBcv={() => syncBcvRate(false)}
            onSaveStore={handleSaveStoreSettings}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        <ul className="bottom-nav-list">
          <li>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'pos' ? 'page' : undefined}
              onClick={() => setActiveTab('pos')}
            >
              <ShoppingCart size={21} aria-hidden="true" />
              <span>Caja</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'inventory' ? 'page' : undefined}
              onClick={() => setActiveTab('inventory')}
            >
              <Package size={21} aria-hidden="true" />
              <span>Stock</span>
              {lowStockBadge > 0 && (
                <span className="nav-badge" aria-label={`${lowStockBadge} productos con stock bajo o agotado`}>
                  {lowStockBadge}
                </span>
              )}
            </button>
          </li>
          <li>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'sales' ? 'page' : undefined}
              onClick={() => setActiveTab('sales')}
            >
              <ReceiptText size={21} aria-hidden="true" />
              <span>Ventas</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              onClick={() => setActiveTab('settings')}
            >
              <Settings size={21} aria-hidden="true" />
              <span>Ajustes</span>
            </button>
          </li>
        </ul>
      </nav>

      <BcvRateModal
        open={bcvModalOpen}
        onClose={() => setBcvModalOpen(false)}
        settings={settings}
        isSyncing={isSyncingBcv}
        isOnline={isOnline}
        onSyncAuto={() => syncBcvRate(false)}
        onSaveManual={handleSaveManualBcv}
      />

      <ProductFormModal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        product={editingProduct}
        categories={settings.categories}
        bcvRate={settings.bcvRate}
        onSubmit={handleSaveProduct}
      />

      <StockMovementModal
        open={stockProduct !== null}
        onClose={() => setStockProduct(null)}
        product={stockProduct}
        onSubmit={handleAdjustStock}
      />

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        cartItems={cartItems}
        settings={settings}
        onUpdateQty={handleUpdateCartQty}
        onOpenBcvModal={() => setBcvModalOpen(true)}
        onGoToSettings={() => setActiveTab('settings')}
        onConfirmSale={handleConfirmSale}
      />

      <SaleDetailModal
        open={selectedSale !== null}
        onClose={() => setSelectedSale(null)}
        sale={selectedSale}
        storeName={settings.storeName}
        onVoidSale={handleVoidSale}
      />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <MotoTiaApp />
    </ToastProvider>
  );
}
