import { useState, type FormEvent } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { formatRate, parsePositiveNumber } from '../domain/currency';
import { formatShortDateTime } from '../domain/receipt';
import type { AppSettings } from '../domain/types';

interface BcvRateModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  isSyncing: boolean;
  isOnline: boolean;
  onSyncAuto: () => Promise<void>;
  onSaveManual: (rate: number) => Promise<void>;
}

export function BcvRateModal({
  open,
  onClose,
  settings,
  isSyncing,
  isOnline,
  onSyncAuto,
  onSaveManual,
}: BcvRateModalProps) {
  const [manualInput, setManualInput] = useState(
    settings.bcvRate > 0 ? String(settings.bcvRate) : '',
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parsePositiveNumber(manualInput);
    if (parsed === null) {
      setError('Ingresa una tasa válida mayor a 0 (ejemplo: 58,45).');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSaveManual(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la tasa.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog open={open} onClose={onClose} title="Tasa BCV del día">
      <div className="live-calc-box" style={{ gridTemplateColumns: '1fr' }}>
        <div className="live-calc-item">
          <span className="live-calc-label">Tasa activa</span>
          <span className="live-calc-val tabular" style={{ fontSize: '1.6rem' }}>
            {settings.bcvRate > 0 ? formatRate(settings.bcvRate) : 'Sin configurar'}
          </span>
        </div>
        <div className="inv-meta" style={{ marginTop: '0.25rem' }}>
          {settings.bcvRateSource === 'auto' ? (
            <span className="badge badge-ok">
              <CheckCircle2 size={12} aria-hidden="true" />
              Automática · {settings.bcvProviderName ?? 'BCV'}
            </span>
          ) : (
            <span className="badge badge-low">
              <AlertTriangle size={12} aria-hidden="true" />
              Tasa manual
            </span>
          )}
          {settings.bcvUpdatedAt && (
            <span>Actualizada: {formatShortDateTime(settings.bcvUpdatedAt)}</span>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="alert-banner">
          <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>
            Estás sin conexión. Se mantiene la última tasa guardada en el teléfono o puedes fijar una manual.
          </span>
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary btn-block"
        onClick={async () => {
          setError('');
          await onSyncAuto();
        }}
        disabled={isSyncing || !isOnline}
      >
        <RefreshCw
          size={18}
          className={isSyncing ? 'spin' : undefined}
          aria-hidden="true"
        />
        {isSyncing ? 'Consultando BCV...' : 'Actualizar tasa BCV automáticamente'}
      </button>

      <hr className="divider" />

      <form className="form-stack" onSubmit={handleManualSubmit} noValidate>
        <div className="field">
          <label htmlFor="manual-bcv-input">Usar tasa manual (opcional)</label>
          <span id="manual-bcv-hint" className="field-hint">
            Útil si no tienes internet o deseas usar una tasa específica hoy.
          </span>
          <input
            id="manual-bcv-input"
            className="input tabular"
            type="text"
            inputMode="decimal"
            placeholder="Ej. 58,50"
            value={manualInput}
            aria-describedby="manual-bcv-hint"
            onChange={(e) => {
              setManualInput(e.target.value);
              if (error) setError('');
            }}
          />
          {error && (
            <span role="alert" style={{ color: 'var(--color-danger)', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
              {error}
            </span>
          )}
        </div>
        <button
          type="submit"
          className="btn btn-secondary btn-block"
          disabled={saving}
        >
          {saving ? 'Guardando...' : 'Guardar tasa manual'}
        </button>
      </form>
    </ModalDialog>
  );
}
