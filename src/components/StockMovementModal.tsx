import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { parseNonNegativeNumber, parsePositiveNumber } from '../domain/currency';
import type { Product } from '../domain/types';

interface StockMovementModalProps {
  open: boolean;
  onClose: () => void;
  product: Product | null;
  onSubmit: (params: {
    productId: string;
    type: 'IN' | 'OUT';
    quantity: number;
    reason: string;
    newCostUsd?: number;
  }) => Promise<void>;
}

const IN_REASONS = ['Compra a proveedor', 'Devolución cliente', 'Conteo físico'];
const OUT_REASONS = ['Dañado / Merma', 'Uso interno', 'Conteo físico'];

export function StockMovementModal({
  open,
  onClose,
  product,
  onSubmit,
}: StockMovementModalProps) {
  const [type, setType] = useState<'IN' | 'OUT'>('IN');
  const [qtyRaw, setQtyRaw] = useState('1');
  const [reason, setReason] = useState('Compra a proveedor');
  const [costRaw, setCostRaw] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !product) return;
    setType('IN');
    setQtyRaw('1');
    setReason('Compra a proveedor');
    setCostRaw(String(product.costUsd));
    setError('');
  }, [open, product]);

  const parsedQty = parsePositiveNumber(qtyRaw);
  const validQty =
    parsedQty !== null && Number.isInteger(parsedQty) ? parsedQty : 0;
  const projectedStock = product
    ? type === 'IN'
      ? product.stock + validQty
      : product.stock - validQty
    : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (validQty <= 0) {
      setError('Ingresa una cantidad entera mayor a 0.');
      return;
    }
    if (type === 'OUT' && validQty > product.stock) {
      setError(`No puedes descontar más del stock disponible (${product.stock}).`);
      return;
    }
    const newCost =
      type === 'IN' && costRaw.trim() !== ''
        ? parseNonNegativeNumber(costRaw)
        : undefined;
    if (newCost === null) {
      setError('El costo unitario debe ser un número válido.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSubmit({
        productId: product.id,
        type,
        quantity: validQty,
        reason: reason.trim() || (type === 'IN' ? 'Entrada manual' : 'Salida manual'),
        newCostUsd: newCost,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  const quickReasons = type === 'IN' ? IN_REASONS : OUT_REASONS;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={product ? `Ajustar stock` : 'Ajustar stock'}
    >
      {product && (
        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="inv-row-main">
            {product.imageDataUrl && (
              <img
                src={product.imageDataUrl}
                alt={product.name}
                className="inv-thumb"
              />
            )}
            <div className="inv-info">
              <p className="inv-title">{product.name}</p>
              <span className="inv-meta">
                Stock actual: <strong className="tabular">{product.stock} und.</strong>
              </span>
            </div>
          </div>

          <div className="segmented" role="group" aria-label="Tipo de movimiento">
            <button
              type="button"
              className="segmented-btn"
              aria-pressed={type === 'IN'}
              onClick={() => {
                setType('IN');
                setReason('Compra a proveedor');
                setError('');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <ArrowDownLeft size={16} aria-hidden="true" />
                Entrada (+)
              </span>
            </button>
            <button
              type="button"
              className="segmented-btn"
              aria-pressed={type === 'OUT'}
              onClick={() => {
                setType('OUT');
                setReason('Dañado / Merma');
                setError('');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <ArrowUpRight size={16} aria-hidden="true" />
                Salida (-)
              </span>
            </button>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="mov-qty">Cantidad</label>
              <input
                id="mov-qty"
                className="input tabular"
                type="text"
                inputMode="numeric"
                value={qtyRaw}
                onChange={(e) => {
                  setQtyRaw(e.target.value);
                  if (error) setError('');
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="mov-projected">Nuevo stock</label>
              <input
                id="mov-projected"
                className="input tabular"
                type="text"
                readOnly
                disabled
                value={`${Math.max(0, projectedStock)} und.`}
                style={{
                  fontWeight: 800,
                  color:
                    projectedStock < 0
                      ? 'var(--color-danger)'
                      : 'var(--color-text)',
                }}
              />
            </div>
          </div>

          {type === 'IN' && (
            <div className="field">
              <label htmlFor="mov-cost">Actualizar costo unitario USD (opcional)</label>
              <input
                id="mov-cost"
                className="input tabular"
                type="text"
                inputMode="decimal"
                placeholder="Dejar igual"
                value={costRaw}
                onChange={(e) => setCostRaw(e.target.value)}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="mov-reason">Motivo</label>
            <div className="chip-row">
              {quickReasons.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="chip"
                  aria-pressed={reason === chip}
                  onClick={() => setReason(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
            <input
              id="mov-reason"
              className="input"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          {error && (
            <div role="alert" className="alert-banner danger">
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className={
              type === 'IN'
                ? 'btn btn-success btn-block'
                : 'btn btn-danger btn-block'
            }
            disabled={saving}
          >
            {saving
              ? 'Registrando...'
              : type === 'IN'
                ? `Registrar entrada (+${validQty})`
                : `Registrar salida (-${validQty})`}
          </button>
        </form>
      )}
    </ModalDialog>
  );
}
