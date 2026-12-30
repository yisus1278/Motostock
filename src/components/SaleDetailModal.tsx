import { useEffect, useState, type FormEvent } from 'react';
import { Copy, RotateCcw, Share2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { formatBs, formatRate, formatUsd } from '../domain/currency';
import {
  buildReceiptText,
  formatFolio,
  formatShortDateTime,
} from '../domain/receipt';
import { getPaymentMethodMeta, type Sale } from '../domain/types';
import { useToast } from './ToastRegion';

interface SaleDetailModalProps {
  open: boolean;
  onClose: () => void;
  sale: Sale | null;
  storeName: string;
  onVoidSale: (saleId: string, reason: string) => Promise<void>;
}

export function SaleDetailModal({
  open,
  onClose,
  sale,
  storeName,
  onVoidSale,
}: SaleDetailModalProps) {
  const { showToast } = useToast();
  const [confirmingVoid, setConfirmingVoid] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmingVoid(false);
      setVoidReason('');
      setError('');
    }
  }, [open, sale?.id]);

  if (!sale) {
    return (
      <ModalDialog open={open} onClose={onClose} title="Detalle de venta">
        <span />
      </ModalDialog>
    );
  }

  const paymentMeta = getPaymentMethodMeta(sale.paymentMethod);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildReceiptText(sale, storeName));
      showToast('Recibo copiado', 'success');
    } catch {
      showToast('No se pudo copiar el recibo.', 'warning');
    }
  };

  const handleShare = () => {
    const text = buildReceiptText(sale, storeName);
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  const handleVoidSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim()) {
      setError('Escribe el motivo para anular esta venta.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onVoidSale(sale.id, voidReason.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo anular la venta.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Venta ${formatFolio(sale.folio)}`}
    >
      <div className="inv-meta">
        <span
          className={
            sale.status === 'COMPLETED' ? 'badge badge-ok' : 'badge badge-out'
          }
        >
          {sale.status === 'COMPLETED' ? 'Completada' : 'Anulada'}
        </span>
        <span>{formatShortDateTime(sale.createdAt)}</span>
      </div>

      {sale.status === 'VOIDED' && sale.voidReason && (
        <div className="alert-banner danger">
          <span>
            <strong>Motivo de anulación:</strong> {sale.voidReason}
          </span>
        </div>
      )}

      <div>
        {sale.items.map((item) => (
          <div key={item.productId} className="cart-item-row">
            <div>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                {item.qty}x {item.name}
              </div>
              <div
                className="tabular"
                style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}
              >
                {formatUsd(item.unitPriceUsd)} c/u · Ganancia: {formatUsd(item.profitUsd)}
              </div>
            </div>
            <strong className="tabular">{formatUsd(item.subtotalUsd)}</strong>
          </div>
        ))}
      </div>

      <div className="live-calc-box">
        <div className="live-calc-item">
          <span className="live-calc-label">Total USD</span>
          <span className="live-calc-val">{formatUsd(sale.totalUsd)}</span>
        </div>
        <div className="live-calc-item">
          <span className="live-calc-label">Total Bs.</span>
          <span className="live-calc-val" style={{ color: 'var(--color-primary-text)' }}>
            {formatBs(sale.totalBs)}
          </span>
        </div>
        <div className="live-calc-item">
          <span className="live-calc-label">Método de pago</span>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 700 }}>
            {paymentMeta.label}
            {sale.paymentReference ? ` · Ref. ${sale.paymentReference}` : ''}
          </span>
        </div>
        <div className="live-calc-item">
          <span className="live-calc-label">Ganancia / Tasa</span>
          <span
            className="tabular"
            style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 700,
              color: 'var(--color-success)',
            }}
          >
            {formatUsd(sale.totalProfitUsd)} · {formatRate(sale.bcvRate)}
          </span>
        </div>
      </div>

      {(sale.customerName || sale.notes) && (
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
          {sale.customerName && <div>Cliente: {sale.customerName}</div>}
          {sale.notes && <div>Nota: {sale.notes}</div>}
        </div>
      )}

      <div className="field-row">
        <button type="button" className="btn btn-success" onClick={handleShare}>
          <Share2 size={17} aria-hidden="true" />
          WhatsApp
        </button>
        <button type="button" className="btn btn-secondary" onClick={handleCopy}>
          <Copy size={17} aria-hidden="true" />
          Copiar recibo
        </button>
      </div>

      {sale.status === 'COMPLETED' && (
        <>
          <hr className="divider" />
          {!confirmingVoid ? (
            <button
              type="button"
              className="btn btn-danger-outline btn-block"
              onClick={() => setConfirmingVoid(true)}
            >
              <RotateCcw size={17} aria-hidden="true" />
              Anular venta y devolver stock
            </button>
          ) : (
            <form className="form-stack" onSubmit={handleVoidSubmit} noValidate>
              <div className="alert-banner">
                <span>
                  La venta no se borra: queda registrada como <strong>Anulada</strong> y el stock vuelve al inventario.
                </span>
              </div>
              <div className="field">
                <label htmlFor="void-reason">Motivo de anulación *</label>
                <input
                  id="void-reason"
                  className="input"
                  type="text"
                  placeholder="Ej. Error de cobro o devolución"
                  value={voidReason}
                  onChange={(e) => {
                    setVoidReason(e.target.value);
                    if (error) setError('');
                  }}
                />
                {error && (
                  <span role="alert" style={{ color: 'var(--color-danger)', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                    {error}
                  </span>
                )}
              </div>
              <div className="field-row">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setConfirmingVoid(false);
                    setError('');
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-danger"
                  disabled={busy}
                >
                  {busy ? 'Anulando...' : 'Confirmar anulación'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </ModalDialog>
  );
}
