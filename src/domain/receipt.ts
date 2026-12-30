import { formatBs, formatRate, formatUsd } from './currency';
import { getPaymentMethodMeta, type PagoMovilInfo, type Sale } from './types';

export function formatFolio(folio: number): string {
  return `#${String(folio).padStart(4, '0')}`;
}

export function formatShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function buildReceiptText(sale: Sale, storeName: string): string {
  const paymentMeta = getPaymentMethodMeta(sale.paymentMethod);
  const lines: string[] = [
    `*${storeName.trim() || 'MotoTia'}*`,
    `Comprobante ${formatFolio(sale.folio)}${sale.status === 'VOIDED' ? ' (ANULADA)' : ''}`,
    `Fecha: ${formatShortDateTime(sale.createdAt)}`,
  ];

  if (sale.customerName?.trim()) {
    lines.push(`Cliente: ${sale.customerName.trim()}`);
  }

  lines.push('------------------------');
  for (const item of sale.items) {
    lines.push(
      `${item.qty}x ${item.name} — ${formatUsd(item.subtotalUsd)}`,
    );
  }
  lines.push('------------------------');
  lines.push(`Total USD: *${formatUsd(sale.totalUsd)}*`);
  lines.push(`Tasa BCV: ${formatRate(sale.bcvRate)}`);
  lines.push(`Total Bs.: *${formatBs(sale.totalBs)}*`);
  lines.push(`Pago: ${paymentMeta.label}`);

  if (sale.paymentReference?.trim()) {
    lines.push(`Ref.: ${sale.paymentReference.trim()}`);
  }
  if (sale.notes?.trim()) {
    lines.push(`Nota: ${sale.notes.trim()}`);
  }
  if (sale.status === 'VOIDED' && sale.voidReason) {
    lines.push(`Motivo anulación: ${sale.voidReason}`);
  }

  lines.push('¡Gracias por su compra!');
  return lines.join('\n');
}

export function buildPagoMovilCopyText(
  info: PagoMovilInfo,
  amountBs?: number,
): string {
  const lines: string[] = ['Datos Pago Móvil'];
  if (info.bank.trim()) lines.push(`Banco: ${info.bank.trim()}`);
  if (info.phone.trim()) lines.push(`Teléfono: ${info.phone.trim()}`);
  if (info.idNumber.trim()) lines.push(`CI/RIF: ${info.idNumber.trim()}`);
  if (info.holderName.trim()) lines.push(`Titular: ${info.holderName.trim()}`);
  if (amountBs && amountBs > 0) {
    lines.push(`Monto: ${formatBs(amountBs)}`);
  }
  return lines.join('\n');
}

export function hasPagoMovilData(info: PagoMovilInfo): boolean {
  return Boolean(info.bank.trim() && info.phone.trim() && info.idNumber.trim());
}
