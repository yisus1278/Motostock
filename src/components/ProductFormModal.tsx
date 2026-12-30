import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, ImagePlus, Trash2, Package } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  formatBs,
  formatUsd,
  parseNonNegativeInt,
  parseNonNegativeNumber,
  parsePositiveNumber,
  usdToBs,
} from '../domain/currency';
import { calculateMarginPercent, calculateUnitProfit } from '../domain/pricing';
import type { Product, ProductInput } from '../domain/types';
import { compressImageFile } from '../services/imageService';
import { useToast } from './ToastRegion';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  product: Product | null;
  categories: readonly string[];
  bcvRate: number;
  onSubmit: (input: ProductInput, editingId?: string) => Promise<void>;
}

export function ProductFormModal({
  open,
  onClose,
  product,
  categories,
  bcvRate,
  onSubmit,
}: ProductFormModalProps) {
  const { showToast } = useToast();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState(categories[0] ?? 'Accesorios');
  const [sku, setSku] = useState('');
  const [costRaw, setCostRaw] = useState('');
  const [priceRaw, setPriceRaw] = useState('');
  const [stockRaw, setStockRaw] = useState('1');
  const [minStockRaw, setMinStockRaw] = useState('2');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>();
  const [processingImg, setProcessingImg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (product) {
      setName(product.name);
      setCategory(product.category);
      setSku(product.sku ?? '');
      setCostRaw(String(product.costUsd));
      setPriceRaw(String(product.priceUsd));
      setStockRaw(String(product.stock));
      setMinStockRaw(String(product.minStock));
      setImageDataUrl(product.imageDataUrl);
    } else {
      setName('');
      setCategory(categories[0] ?? 'Accesorios');
      setSku('');
      setCostRaw('');
      setPriceRaw('');
      setStockRaw('1');
      setMinStockRaw('2');
      setImageDataUrl(undefined);
    }
    setError('');
  }, [open, product, categories]);

  const parsedCost = parseNonNegativeNumber(costRaw) ?? 0;
  const parsedPrice = parsePositiveNumber(priceRaw) ?? 0;
  const unitProfit = parsedPrice > 0 ? calculateUnitProfit(parsedPrice, parsedCost) : 0;
  const marginPct = parsedPrice > 0 ? calculateMarginPercent(parsedPrice, parsedCost) : 0;
  const priceBs = parsedPrice > 0 ? usdToBs(parsedPrice, bcvRate) : 0;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingImg(true);
    try {
      const compressed = await compressImageFile(file, 640, 0.78);
      setImageDataUrl(compressed);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo cargar la foto.',
        'error',
      );
    } finally {
      setProcessingImg(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Escribe el nombre del producto.');
      return;
    }
    const cost = costRaw.trim() === '' ? 0 : parseNonNegativeNumber(costRaw);
    if (cost === null) {
      setError('El costo debe ser un número válido (0 o mayor).');
      return;
    }
    const price = parsePositiveNumber(priceRaw);
    if (price === null) {
      setError('El precio de venta en USD debe ser mayor a 0.');
      return;
    }
    const stock = product ? product.stock : parseNonNegativeInt(stockRaw);
    if (stock === null) {
      setError('El stock inicial debe ser un entero mayor o igual a 0.');
      return;
    }
    const minStock = parseNonNegativeInt(minStockRaw);
    if (minStock === null) {
      setError('El stock mínimo debe ser un entero mayor o igual a 0.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSubmit(
        {
          name: name.trim(),
          category,
          sku: sku.trim() || undefined,
          costUsd: cost,
          priceUsd: price,
          stock,
          minStock,
          imageDataUrl,
        },
        product?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  const allCategories = categories.includes(category)
    ? categories
    : [category, ...categories];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={product ? 'Editar producto' : 'Nuevo producto'}
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="prod-photo-camera">Foto del accesorio</label>
          <div className="photo-picker">
            <div className="photo-preview">
              {imageDataUrl ? (
                <img src={imageDataUrl} alt={name || 'Vista previa del producto'} />
              ) : (
                <Package size={32} aria-hidden="true" />
              )}
            </div>
            <div className="photo-actions">
              <input
                ref={cameraInputRef}
                id="prod-photo-camera"
                type="file"
                accept="image/*"
                capture="environment"
                className="visually-hidden"
                onChange={handleFileChange}
              />
              <input
                ref={galleryInputRef}
                id="prod-photo-gallery"
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                className="btn btn-dark btn-sm"
                disabled={processingImg}
                onClick={() => cameraInputRef.current?.click()}
              >
                <Camera size={16} aria-hidden="true" />
                {processingImg ? 'Comprimiendo...' : 'Tomar foto'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={processingImg}
                onClick={() => galleryInputRef.current?.click()}
              >
                <ImagePlus size={16} aria-hidden="true" />
                Elegir de galería
              </button>
              {imageDataUrl && (
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm"
                  onClick={() => setImageDataUrl(undefined)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Quitar foto
                </button>
              )}
            </div>
          </div>
          <span className="field-hint">
            La foto se comprime automáticamente para ocupar poco espacio en tu teléfono.
          </span>
        </div>

        <div className="field">
          <label htmlFor="prod-name">Nombre del producto *</label>
          <input
            id="prod-name"
            className="input"
            type="text"
            placeholder="Ej. Casco Integral Negro Mate"
            value={name}
            required
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="prod-category">Categoría</label>
            <select
              id="prod-category"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="prod-sku">Código / Compatib.</label>
            <input
              id="prod-sku"
              className="input"
              type="text"
              placeholder="Ej. Bera / H4"
              value={sku}
              autoCapitalize="characters"
              onChange={(e) => setSku(e.target.value)}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="prod-cost">Costo USD ($)</label>
            <input
              id="prod-cost"
              className="input tabular"
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={costRaw}
              onChange={(e) => setCostRaw(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="prod-price">Precio venta ($) *</label>
            <input
              id="prod-price"
              className="input tabular"
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={priceRaw}
              required
              onChange={(e) => {
                setPriceRaw(e.target.value);
                if (error) setError('');
              }}
            />
          </div>
        </div>

        <div className="live-calc-box">
          <div className="live-calc-item">
            <span className="live-calc-label">Precio en Bs. (BCV)</span>
            <span className="live-calc-val" style={{ color: 'var(--color-primary-text)' }}>
              {bcvRate > 0 && parsedPrice > 0 ? formatBs(priceBs) : '—'}
            </span>
          </div>
          <div className="live-calc-item">
            <span className="live-calc-label">Ganancia estimada</span>
            <span
              className="live-calc-val"
              style={{
                color: unitProfit >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
              }}
            >
              {parsedPrice > 0 ? `${formatUsd(unitProfit)} (${marginPct}%)` : '—'}
            </span>
          </div>
        </div>

        <div className="field-row">
          {!product ? (
            <div className="field">
              <label htmlFor="prod-stock">Stock inicial</label>
              <input
                id="prod-stock"
                className="input tabular"
                type="text"
                inputMode="numeric"
                value={stockRaw}
                onChange={(e) => setStockRaw(e.target.value)}
              />
            </div>
          ) : (
            <div className="field">
              <label htmlFor="prod-stock-readonly">Stock actual</label>
              <input
                id="prod-stock-readonly"
                className="input tabular"
                type="text"
                value={`${product.stock} und.`}
                readOnly
                disabled
                aria-describedby="stock-readonly-hint"
              />
              <span id="stock-readonly-hint" className="field-hint">
                Usa &quot;+ / - Stock&quot; en inventario para ajustar.
              </span>
            </div>
          )}
          <div className="field">
            <label htmlFor="prod-min-stock">Alerta stock bajo</label>
            <input
              id="prod-min-stock"
              className="input tabular"
              type="text"
              inputMode="numeric"
              value={minStockRaw}
              onChange={(e) => setMinStockRaw(e.target.value)}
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
          disabled={saving || processingImg}
        >
          {saving
            ? 'Guardando...'
            : product
              ? 'Guardar cambios'
              : 'Agregar al inventario'}
        </button>
      </form>
    </ModalDialog>
  );
}
