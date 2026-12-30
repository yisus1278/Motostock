import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Copy,
  Minus,
  Plus,
  Share2,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { formatBs, formatRate, formatUsd } from '../domain/currency';
import { computeCartTotals } from '../domain/pricing';
import {
  buildPagoMovilCopyText,
  buildReceiptText,
  formatFolio,
  hasPagoMovilData,
} from '../domain/receipt';
import {
  PAYMENT_METHODS,
  type AppSettings,
  type CartItem,
  type PaymentMethod,
  type Sale,
} from '../domain/types';
import { useToast } from './ToastRegion';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  cartItems: readonly CartItem[];
  settings: AppSettings;
  onUpdateQty: (productId: string, nextQty: number) => void;
  onOpenBcvModal: () => void;
  onGoToSettings: () => void;
  onConfirmSale: (params: {
    paymentMethod: PaymentMethod;
    paymentReference?: string;
    customerName?: string;
    notes?: string;
  }) => Promise<Sale>;
}

export function CheckoutModal({
  open,
  onClose,
  cartItems,
  settings,
  onUpdateQty,
  onOpenBcvModal,
  onGoToSettings,
  onConfirmSale,
}: CheckoutModalProps) {
  const { showToast } = useToast();
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('pago_movil');
  const [reference, setReference] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  useEffect(() => {
    if (!open) {
      setCompletedSale(null);
      setError('');
      return;
    }
    setPaymentMethod('pago_movil');
    setReference('');
    setCustomerName('');
    setNotes('');
    setError('');
  }, [open]);

  const totals = computeCartTotals(cartItems, settings.bcvRate);
  const selectedMethod =
    PAYMENT_METHODS.find((m) => m.id === paymentMethod) ?? PAYMENT_METHODS[0];
  const hasPm = hasPagoMovilData(settings.pagoMovil);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copiado`, 'success');
    } catch {
      showToast('No se pudo copiar automáticamente.', 'warning');
    }
  };

  const handleShareWhatsApp = (sale: Sale) => {
    const text = buildReceiptText(sale, settings.storeName);
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) {
      setError('El carrito está vacío.');
      return;
    }
    if (settings.bcvRate <= 0) {
      setError('Debes sincronizar o ingresar la tasa BCV antes de cobrar.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const sale = await onConfirmSale({
        paymentMethod,
        paymentReference: selectedMethod.supportsReference ? reference : undefined,
        customerName,
        notes,
      });
      setCompletedSale(sale);
      showToast(`Venta ${formatFolio(sale.folio)} registrada`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el cobro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={completedSale ? `Venta ${formatFolio(completedSale.folio)}` : 'Cobrar venta'}
    >
      {completedSale ? (
        <div className="form-stack">
          <div className="alert-banner success" style={{ alignItems: 'center' }}>
            <CheckCircle2 size={24} aria-hidden="true" style={{ flexShrink: 0 }} />
            <div>
              <strong>¡Cobro completado y stock descontado!</strong>
              <div style={{ fontSize: 'var(--text-xs)', marginTop: '0.15rem' }}>
                {formatUsd(completedSale.totalUsd)} · {formatBs(completedSale.totalBs)}
              </div>
            </div>
          </div>

          <div
            className="card"
            style={{
              backgroundColor: 'var(--color-surface-alt)',
              whiteSpace: 'pre-wrap',
              fontSize: 'var(--text-sm)',
              lineHeight: 1.5,
            }}
          >
            {buildReceiptText(completedSale, settings.storeName)}
          </div>

          <div className="field-row">
            <button
              type="button"
              className="btn btn-success"
              onClick={() => handleShareWhatsApp(completedSale)}
            >
              <Share2 size={18} aria-hidden="true" />
              WhatsApp
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                handleCopy(
                  buildReceiptText(completedSale, settings.storeName),
                  'Recibo',
                )
              }
            >
              <Copy size={18} aria-hidden="true" />
              Copiar
            </button>
          </div>

          <button
            type="button"
            className="btn btn-dark btn-block"
            onClick={onClose}
          >
            Listo · Nueva venta
          </button>
        </div>
      ) : (
        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {settings.bcvRate <= 0 && (
            <div className="alert-banner" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <AlertTriangle size={18} aria-hidden="true" />
                <span>Falta configurar la tasa BCV para calcular Bs.</span>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => {
                  onClose();
                  onOpenBcvModal();
                }}
              >
                Configurar
              </button>
            </div>
          )}

          <div>
            <h2
              style={{
                margin: '0 0 0.35rem',
                fontSize: 'var(--text-sm)',
                color: 'var(--color-text-muted)',
              }}
            >
              Productos ({totals.itemCount})
            </h2>
            {cartItems.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
                No hay productos en el carrito.
              </p>
            ) : (
              <div>
                {cartItems.map(({ product, qty }) => (
                  <div key={product.id} className="cart-item-row">
                    <div style={{ minInlineSize: 0, flex: '1 1 auto' }}>
                      <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                        {product.name}
                      </div>
                      <div className="tabular" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                        {formatUsd(product.priceUsd)} c/u · Sub:{' '}
                        <strong>{formatUsd(product.priceUsd * qty)}</strong>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`Quitar una unidad de ${product.name}`}
                        onClick={() => onUpdateQty(product.id, qty - 1)}
                      >
                        {qty === 1 ? (
                          <Trash2 size={15} aria-hidden="true" />
                        ) : (
                          <Minus size={15} aria-hidden="true" />
                        )}
                      </button>
                      <span
                        className="stepper-qty"
                        style={{ minInlineSize: '1.5rem', textAlign: 'center' }}
                      >
                        {qty}
                      </span>
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`Agregar una unidad de ${product.name}`}
                        disabled={qty >= product.stock}
                        onClick={() => onUpdateQty(product.id, qty + 1)}
                      >
                        <Plus size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            className="card"
            style={{
              backgroundColor: 'var(--color-header)',
              color: '#ffffff',
              borderColor: 'transparent',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: 'var(--text-xs)', color: '#cbd5e1', fontWeight: 700 }}>
                TOTAL A COBRAR
              </span>
              <span className="tabular" style={{ fontSize: 'var(--text-xs)', color: '#cbd5e1' }}>
                {formatRate(settings.bcvRate)}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '0.3rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span className="tabular" style={{ fontSize: '1.7rem', fontWeight: 800 }}>
                {formatUsd(totals.totalUsd)}
              </span>
              <span className="tabular" style={{ fontSize: '1.15rem', fontWeight: 700, color: '#fdba74' }}>
                {settings.bcvRate > 0 ? formatBs(totals.totalBs) : 'Sin tasa BCV'}
              </span>
            </div>
            <div className="tabular" style={{ fontSize: 'var(--text-xs)', color: '#86efac', marginTop: '0.35rem', fontWeight: 600 }}>
              Ganancia estimada en esta venta: {formatUsd(totals.totalProfitUsd)}
            </div>
          </div>

          <fieldset className="payment-fieldset">
            <legend className="payment-legend">Método de pago</legend>
            <div className="payment-grid">
              {PAYMENT_METHODS.map((method) => (
                <div key={method.id} className="payment-option">
                  <input
                    id={`pay-${method.id}`}
                    type="radio"
                    name="paymentMethod"
                    value={method.id}
                    checked={paymentMethod === method.id}
                    className="visually-hidden"
                    onChange={() => setPaymentMethod(method.id)}
                  />
                  <label htmlFor={`pay-${method.id}`} className="payment-card">
                    <span>{method.shortLabel}</span>
                    <span className="pm-currency">{method.currency}</span>
                  </label>
                </div>
              ))}
            </div>
          </fieldset>

          {paymentMethod === 'pago_movil' && (
            <div className="alert-banner info" style={{ flexDirection: 'column', gap: '0.5rem' }}>
              {hasPm ? (
                <>
                  <div style={{ fontSize: 'var(--text-xs)', lineHeight: 1.5 }}>
                    <strong>Datos para tu cliente:</strong>
                    <div>
                      {settings.pagoMovil.bank} · {settings.pagoMovil.phone} ·{' '}
                      {settings.pagoMovil.idNumber}
                    </div>
                    {settings.pagoMovil.holderName && (
                      <div>{settings.pagoMovil.holderName}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      handleCopy(
                        buildPagoMovilCopyText(
                          settings.pagoMovil,
                          settings.bcvRate > 0 ? totals.totalBs : undefined,
                        ),
                        'Pago Móvil',
                      )
                    }
                  >
                    <Copy size={15} aria-hidden="true" />
                    Copiar datos + monto Bs.
                  </button>
                </>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', inlineSize: '100%' }}>
                  <span style={{ fontSize: 'var(--text-xs)' }}>
                    Agrega tus datos de Pago Móvil para copiarlos rápido al cobrar.
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      onClose();
                      onGoToSettings();
                    }}
                  >
                    Configurar
                  </button>
                </div>
              )}
            </div>
          )}

          {selectedMethod.supportsReference && (
            <div className="field">
              <label htmlFor="checkout-ref">Referencia (opcional)</label>
              <input
                id="checkout-ref"
                className="input tabular"
                type="text"
                inputMode="numeric"
                placeholder="Últimos dígitos de la operación"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          )}

          <div className="field-row">
            <div className="field">
              <label htmlFor="checkout-customer">Cliente (opcional)</label>
              <input
                id="checkout-customer"
                className="input"
                type="text"
                placeholder="Nombre"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="checkout-note">Nota (opcional)</label>
              <input
                id="checkout-note"
                className="input"
                type="text"
                placeholder="Ej. moto Bera"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="alert-banner danger">
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting || cartItems.length === 0 || settings.bcvRate <= 0}
          >
            {submitting
              ? 'Registrando venta...'
              : `Confirmar Cobro · ${formatUsd(totals.totalUsd)}`}
          </button>
        </form>
      )}
    </ModalDialog>
  );
}
