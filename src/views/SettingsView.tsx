import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  Plus,
  RefreshCw,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { formatRate } from '../domain/currency';
import { formatShortDateTime } from '../domain/receipt';
import type { AppSettings, PagoMovilInfo } from '../domain/types';
import {
  downloadTextFile,
  exportBackupJson,
  importBackupJson,
  validateBackupPayload,
} from '../services/backupService';
import { useToast } from '../components/ToastRegion';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface SettingsViewProps {
  settings: AppSettings;
  isOnline: boolean;
  isSyncingBcv: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
  onInstallPwa: () => Promise<void>;
  onOpenBcvModal: () => void;
  onSyncBcv: () => Promise<void>;
  onSaveStore: (params: {
    storeName: string;
    pagoMovil: PagoMovilInfo;
    categories: string[];
  }) => Promise<void>;
}

export function SettingsView({
  settings,
  isOnline,
  isSyncingBcv,
  installPrompt,
  onInstallPwa,
  onOpenBcvModal,
  onSyncBcv,
  onSaveStore,
}: SettingsViewProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [storeName, setStoreName] = useState(settings.storeName);
  const [bank, setBank] = useState(settings.pagoMovil.bank);
  const [phone, setPhone] = useState(settings.pagoMovil.phone);
  const [idNumber, setIdNumber] = useState(settings.pagoMovil.idNumber);
  const [holderName, setHolderName] = useState(settings.pagoMovil.holderName);
  const [newCategory, setNewCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  useEffect(() => {
    setStoreName(settings.storeName);
    setBank(settings.pagoMovil.bank);
    setPhone(settings.pagoMovil.phone);
    setIdNumber(settings.pagoMovil.idNumber);
    setHolderName(settings.pagoMovil.holderName);
  }, [settings]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveStore({
        storeName,
        pagoMovil: { bank, phone, idNumber, holderName },
        categories: settings.categories,
      });
      showToast('Datos guardados en este teléfono', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo guardar.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (
      settings.categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())
    ) {
      showToast('Esa categoría ya existe.', 'warning');
      return;
    }
    await onSaveStore({
      storeName: settings.storeName,
      pagoMovil: settings.pagoMovil,
      categories: [...settings.categories, trimmed],
    });
    setNewCategory('');
    showToast(`Categoría "${trimmed}" agregada`, 'success');
  };

  const handleRemoveCategory = async (cat: string) => {
    if (settings.categories.length <= 1) {
      showToast('Debes mantener al menos una categoría.', 'warning');
      return;
    }
    await onSaveStore({
      storeName: settings.storeName,
      pagoMovil: settings.pagoMovil,
      categories: settings.categories.filter((c) => c !== cat),
    });
  };

  const handleExport = async () => {
    setBackingUp(true);
    try {
      const { filename, json, stats } = await exportBackupJson();
      downloadTextFile(filename, json);
      showToast(
        `Respaldo descargado (${stats.products} prod., ${stats.sales} ventas)`,
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Error al exportar respaldo.',
        'error',
      );
    } finally {
      setBackingUp(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsedJson: unknown = JSON.parse(text);
      const payload = validateBackupPayload(parsedJson);
      const confirmed = window.confirm(
        `Se reemplazarán los datos actuales de este teléfono por el respaldo:\n• ${payload.data.products.length} productos\n• ${payload.data.sales.length} ventas\n• ${payload.data.stockMovements.length} movimientos\n\n¿Deseas continuar?`,
      );
      if (!confirmed) return;

      const stats = await importBackupJson(payload);
      showToast(
        `Respaldo restaurado (${stats.products} productos, ${stats.sales} ventas)`,
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Archivo de respaldo inválido.',
        'error',
      );
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ajustes</h1>
          <p className="page-subtitle">
            Tasa BCV, Pago Móvil, categorías y respaldo local
          </p>
        </div>
      </div>

      {/* BCV Card */}
      <section className="card form-stack" style={{ gap: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 'var(--text-base)' }}>Tasa BCV del día</h2>
            <div className="inv-meta" style={{ marginTop: '0.2rem' }}>
              <strong className="tabular" style={{ color: 'var(--color-text)' }}>
                {formatRate(settings.bcvRate)}
              </strong>
              <span>
                · {settings.bcvRateSource === 'auto' ? 'Automática' : 'Manual'}
              </span>
            </div>
            {settings.bcvUpdatedAt && (
              <div className="kpi-sub">
                Última actualización: {formatShortDateTime(settings.bcvUpdatedAt)}
              </div>
            )}
          </div>
        </div>
        <div className="field-row">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={isSyncingBcv || !isOnline}
            onClick={onSyncBcv}
          >
            <RefreshCw
              size={15}
              className={isSyncingBcv ? 'spin' : undefined}
              aria-hidden="true"
            />
            Actualizar
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenBcvModal}
          >
            Ajustar manual
          </button>
        </div>
      </section>

      {/* Store & Pago Movil */}
      <section className="card">
        <form className="form-stack" onSubmit={handleSaveProfile}>
          <h2 style={{ margin: 0, fontSize: 'var(--text-base)' }}>
            Tienda y Pago Móvil
          </h2>

          <div className="field">
            <label htmlFor="cfg-store-name">Nombre del negocio</label>
            <input
              id="cfg-store-name"
              className="input"
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="cfg-pm-bank">Banco (Pago Móvil)</label>
            <input
              id="cfg-pm-bank"
              className="input"
              type="text"
              placeholder="Ej. Banesco (0134)"
              value={bank}
              onChange={(e) => setBank(e.target.value)}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="cfg-pm-phone">Teléfono</label>
              <input
                id="cfg-pm-phone"
                className="input tabular"
                type="tel"
                inputMode="tel"
                placeholder="0414-0000000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cfg-pm-id">CI / RIF</label>
              <input
                id="cfg-pm-id"
                className="input"
                type="text"
                placeholder="V-12345678"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="cfg-pm-holder">Titular (opcional)</label>
            <input
              id="cfg-pm-holder"
              className="input"
              type="text"
              placeholder="Nombre del titular"
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-dark btn-block" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar datos de tienda'}
          </button>
        </form>
      </section>

      {/* Categories */}
      <section className="card form-stack" style={{ gap: '0.75rem' }}>
        <h2 style={{ margin: 0, fontSize: 'var(--text-base)' }}>Categorías</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          {settings.categories.map((cat) => (
            <span
              key={cat}
              className="badge badge-neutral"
              style={{ fontSize: 'var(--text-xs)', padding: '0.35rem 0.65rem' }}
            >
              {cat}
              <button
                type="button"
                aria-label={`Quitar categoría ${cat}`}
                style={{
                  border: 0,
                  background: 'transparent',
                  padding: 0,
                  display: 'inline-flex',
                  cursor: 'pointer',
                  color: 'inherit',
                }}
                onClick={() => handleRemoveCategory(cat)}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <label htmlFor="cfg-new-cat" className="visually-hidden">
            Nueva categoría
          </label>
          <input
            id="cfg-new-cat"
            className="input"
            type="text"
            placeholder="Nueva categoría..."
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleAddCategory}
            aria-label="Agregar categoría"
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Local Backup */}
      <section className="card form-stack" style={{ gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--text-base)' }}>
            Respaldo local (.json)
          </h2>
          <p className="page-subtitle">
            Guarda una copia con todas tus fotos, stock y ventas por si cambias de teléfono.
          </p>
        </div>
        <div className="field-row">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={backingUp}
            onClick={handleExport}
          >
            <Download size={17} aria-hidden="true" />
            Exportar
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={17} aria-hidden="true" />
            Restaurar
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={handleImportFile}
          />
        </div>
      </section>

      {/* Install PWA */}
      <section className="card form-stack" style={{ gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Smartphone size={20} color="var(--color-primary)" aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: 'var(--text-base)' }}>
            Instalar en el teléfono
          </h2>
        </div>
        {installPrompt ? (
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={onInstallPwa}
          >
            Instalar MotoTia como app
          </button>
        ) : (
          <ul style={{ margin: 0, paddingInlineStart: '1.1rem', fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)', lineHeight: 1.55 }}>
            <li>
              <strong>Android (Chrome):</strong> menú ⋮ → <em>&quot;Instalar aplicación&quot;</em> o <em>&quot;Agregar a pantalla de inicio&quot;</em>.
            </li>
            <li>
              <strong>iPhone (Safari):</strong> botón Compartir → <em>&quot;Agregar a pantalla de inicio&quot;</em>.
            </li>
          </ul>
        )}
      </section>
    </>
  );
}
