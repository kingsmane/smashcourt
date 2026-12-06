import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { formatRp } from '../lib/api';

export interface PosReceiptData {
  receiptNo: string;
  printedAt: string;
  tenantName: string;
  tenantAddress: string;
  tenantCity: string;
  tenantWhatsapp: string;
  cashierName: string;
  customerName: string;
  paymentMethod: string;
  statusLabel: string;
  courtSection?: {
    courtName: string;
    date: string;
    timeRange: string;
    baseAmount: number;
    discountAmount: number;
    voucherCode?: string | null;
    convenienceFee: number;
    courtPaidOff: boolean;
  } | null;
  posItems: Array<{
    name: string;
    qty: number;
    unitPrice: number;
    subtotal: number;
  }>;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
}

interface PosReceiptModalProps {
  receipt: PosReceiptData | null;
  onClose: () => void;
}

const METHOD_LABELS: Record<string, string> = {
  cash: 'TUNAI',
  static_qris: 'QRIS STATIS',
  pg_qris: 'QRIS DINAMIS',
  pg_ewallet: 'E-WALLET (PG)',
  pg_va: 'VIRTUAL ACCOUNT',
  edc: 'EDC / DEBIT',
  manual_transfer: 'TRANSFER BANK',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const PosReceiptModal: React.FC<PosReceiptModalProps> = ({
  receipt,
  onClose,
}) => {
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('58mm');

  if (!receipt) return null;

  const methodText =
    METHOD_LABELS[receipt.paymentMethod] || receipt.paymentMethod.toUpperCase();
  const posSubtotal = receipt.posItems.reduce((s, i) => s + i.subtotal, 0);

  const handlePrint = () => {
    const printWin = window.open('', '_blank', 'width=420,height=680');
    if (!printWin) {
      window.print();
      return;
    }

    const courtRows = receipt.courtSection
      ? `
        <div class="section-title">SEWA LAPANGAN</div>
        <div class="row">
          <span>${escapeHtml(receipt.courtSection.courtName)}</span>
          <span>${escapeHtml(formatRp(receipt.courtSection.baseAmount))}</span>
        </div>
        <div class="sub">${escapeHtml(receipt.courtSection.date)} · ${escapeHtml(
          receipt.courtSection.timeRange
        )}</div>
        ${
          receipt.courtSection.discountAmount > 0
            ? `<div class="row"><span>Diskon (${escapeHtml(
                receipt.courtSection.voucherCode || 'Promo'
              )})</span><span>-${escapeHtml(
                formatRp(receipt.courtSection.discountAmount)
              )}</span></div>`
            : ''
        }
        ${
          receipt.courtSection.convenienceFee > 0
            ? `<div class="row"><span>Biaya Layanan</span><span>${escapeHtml(
                formatRp(receipt.courtSection.convenienceFee)
              )}</span></div>`
            : ''
        }
        <div class="divider"></div>
      `
      : '';

    const posRows =
      receipt.posItems.length > 0
        ? `
        <div class="section-title">POS KANTIN</div>
        ${receipt.posItems
          .map(
            (item) => `
          <div class="item-name">${escapeHtml(item.name)}</div>
          <div class="row sub-row">
            <span>${item.qty} x ${escapeHtml(formatRp(item.unitPrice))}</span>
            <span>${escapeHtml(formatRp(item.subtotal))}</span>
          </div>
        `
          )
          .join('')}
        ${
          receipt.courtSection
            ? `<div class="row" style="margin-top:4px;font-weight:bold;"><span>Subtotal POS</span><span>${escapeHtml(
                formatRp(posSubtotal)
              )}</span></div>`
            : ''
        }
        <div class="divider"></div>
      `
        : '';

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Struk - ${escapeHtml(receipt.tenantName)}</title>
  <style>
    @page {
      size: ${paperWidth} auto;
      margin: 0;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 4mm 3mm;
      width: ${paperWidth};
      font-family: 'Courier New', Courier, monospace;
      font-size: ${paperWidth === '58mm' ? '11px' : '12px'};
      line-height: 1.35;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .gor-name {
      font-size: ${paperWidth === '58mm' ? '14px' : '16px'};
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .muted { font-size: 10px; }
    .divider {
      border-top: 1px dashed #000;
      margin: 6px 0;
    }
    .divider-double {
      border-top: 2px solid #000;
      margin: 6px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 6px;
    }
    .section-title {
      font-weight: 700;
      font-size: 10px;
      letter-spacing: 0.6px;
      margin-bottom: 3px;
    }
    .item-name { font-weight: 700; margin-top: 3px; }
    .sub { font-size: 10px; }
    .sub-row { font-size: 10px; }
    .total-row {
      font-size: ${paperWidth === '58mm' ? '13px' : '14px'};
      font-weight: 900;
    }
    .footer {
      margin-top: 10px;
      text-align: center;
      font-size: 10px;
    }
  </style>
</head>
<body>
  <div class="center">
    <div class="gor-name">${escapeHtml(receipt.tenantName)}</div>
    <div class="muted">${escapeHtml(receipt.tenantAddress)}</div>
    <div class="muted">${escapeHtml(receipt.tenantCity)}${
      receipt.tenantWhatsapp ? ` · WA: ${escapeHtml(receipt.tenantWhatsapp)}` : ''
    }</div>
  </div>
  <div class="divider-double"></div>
  <div class="row sub"><span>No. Struk</span><span>${escapeHtml(receipt.receiptNo)}</span></div>
  <div class="row sub"><span>Tanggal</span><span>${escapeHtml(receipt.printedAt)}</span></div>
  <div class="row sub"><span>Kasir</span><span>${escapeHtml(receipt.cashierName)}</span></div>
  <div class="row sub"><span>Pelanggan</span><span>${escapeHtml(receipt.customerName)}</span></div>
  <div class="row sub"><span>Metode</span><span>${escapeHtml(methodText)}</span></div>
  <div class="divider"></div>
  ${courtRows}
  ${posRows}
  <div class="row total-row"><span>TOTAL</span><span>${escapeHtml(
    formatRp(receipt.totalAmount)
  )}</span></div>
  <div class="row"><span>Dibayar</span><span>${escapeHtml(
    formatRp(receipt.paidAmount)
  )}</span></div>
  ${
    receipt.remainingAmount > 0
      ? `<div class="row" style="font-weight:700;"><span>SISA TAGIHAN</span><span>${escapeHtml(
          formatRp(receipt.remainingAmount)
        )}</span></div>`
      : `<div class="row" style="font-weight:700;"><span>STATUS</span><span>${escapeHtml(
          receipt.statusLabel
        )}</span></div>`
  }
  <div class="divider"></div>
  <div class="footer">
    <div>Terima kasih telah bermain di</div>
    <div style="font-weight:700;">${escapeHtml(receipt.tenantName)}</div>
    <div style="margin-top:4px;">Simpan struk ini sebagai bukti pembayaran.</div>
  </div>
  <script>
    window.onload = function() {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#212120]/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Struk POS"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col border-2 border-[#212120] bg-[#EFF0EC] shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between bg-[#212120] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-[#E0FF4F]" />
            <h3 className="font-display text-xs font-black uppercase tracking-wider">
              Struk POS Thermal ({paperWidth})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-white/80 hover:text-white"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Paper Size Selector */}
        <div className="flex items-center justify-between border-b border-[#212120]/15 bg-white px-5 py-2.5 text-xs">
          <span className="font-bold text-[#212120]">Ukuran Kertas Thermal:</span>
          <div className="inline-flex border border-[#212120]/25">
            <button
              type="button"
              onClick={() => setPaperWidth('58mm')}
              className={`px-3 py-1 font-bold ${
                paperWidth === '58mm'
                  ? 'bg-[#212120] text-[#E0FF4F]'
                  : 'bg-white text-[#212120] hover:bg-[#EFF0EC]'
              }`}
            >
              58mm (Standar)
            </button>
            <button
              type="button"
              onClick={() => setPaperWidth('80mm')}
              className={`px-3 py-1 font-bold ${
                paperWidth === '80mm'
                  ? 'bg-[#212120] text-[#E0FF4F]'
                  : 'bg-white text-[#212120] hover:bg-[#EFF0EC]'
              }`}
            >
              80mm (Lebar)
            </button>
          </div>
        </div>

        {/* Thermal Receipt Paper Preview */}
        <div className="flex justify-center overflow-y-auto p-5">
          <div
            style={{ width: paperWidth === '58mm' ? '230px' : '310px' }}
            className="border border-dashed border-[#212120]/40 bg-white px-4 py-5 font-mono text-[11px] leading-relaxed text-black shadow-md"
          >
            {/* Header GOR Aktif */}
            <div className="text-center">
              <div className="text-sm font-black uppercase tracking-wide">
                {receipt.tenantName}
              </div>
              <div className="mt-0.5 text-[10px] text-neutral-700">
                {receipt.tenantAddress}
              </div>
              <div className="text-[10px] text-neutral-700">
                {receipt.tenantCity}
                {receipt.tenantWhatsapp ? ` · WA: ${receipt.tenantWhatsapp}` : ''}
              </div>
            </div>

            <div className="my-2.5 border-t-2 border-black" />

            {/* Meta Info */}
            <div className="space-y-0.5 text-[10px]">
              <div className="flex justify-between gap-2">
                <span>No. Struk</span>
                <span className="font-bold">{receipt.receiptNo}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Tanggal</span>
                <span>{receipt.printedAt}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Kasir</span>
                <span>{receipt.cashierName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Pelanggan</span>
                <span className="truncate font-bold">{receipt.customerName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Metode</span>
                <span>{methodText}</span>
              </div>
            </div>

            <div className="my-2.5 border-t border-dashed border-black" />

            {/* Court Rental Section */}
            {receipt.courtSection && (
              <>
                <div className="text-[10px] font-bold tracking-wider">SEWA LAPANGAN</div>
                <div className="mt-1 flex justify-between gap-2 font-bold">
                  <span>{receipt.courtSection.courtName}</span>
                  <span>{formatRp(receipt.courtSection.baseAmount)}</span>
                </div>
                <div className="text-[10px] text-neutral-700">
                  {receipt.courtSection.date} · {receipt.courtSection.timeRange}
                </div>
                {receipt.courtSection.discountAmount > 0 && (
                  <div className="flex justify-between gap-2 text-[10px]">
                    <span>Diskon ({receipt.courtSection.voucherCode || 'Promo'})</span>
                    <span>-{formatRp(receipt.courtSection.discountAmount)}</span>
                  </div>
                )}
                {receipt.courtSection.convenienceFee > 0 && (
                  <div className="flex justify-between gap-2 text-[10px]">
                    <span>Biaya Layanan</span>
                    <span>{formatRp(receipt.courtSection.convenienceFee)}</span>
                  </div>
                )}
                <div className="my-2.5 border-t border-dashed border-black" />
              </>
            )}

            {/* POS Items Section */}
            {receipt.posItems.length > 0 && (
              <>
                <div className="text-[10px] font-bold tracking-wider">POS KANTIN</div>
                <div className="mt-1 space-y-1.5">
                  {receipt.posItems.map((item, idx) => (
                    <div key={`${item.name}-${idx}`}>
                      <div className="font-bold">{item.name}</div>
                      <div className="flex justify-between gap-2 text-[10px]">
                        <span>
                          {item.qty} x {formatRp(item.unitPrice)}
                        </span>
                        <span>{formatRp(item.subtotal)}</span>
                      </div>
                    </div>
                  ))}
                </div>
                {receipt.courtSection && (
                  <div className="mt-1.5 flex justify-between gap-2 text-[10px] font-bold">
                    <span>Subtotal POS</span>
                    <span>{formatRp(posSubtotal)}</span>
                  </div>
                )}
                <div className="my-2.5 border-t border-dashed border-black" />
              </>
            )}

            {/* Totals */}
            <div className="space-y-0.5">
              <div className="flex justify-between gap-2 text-xs font-black">
                <span>TOTAL</span>
                <span>{formatRp(receipt.totalAmount)}</span>
              </div>
              <div className="flex justify-between gap-2 text-[11px]">
                <span>Dibayar</span>
                <span>{formatRp(receipt.paidAmount)}</span>
              </div>
              {receipt.remainingAmount > 0 ? (
                <div className="flex justify-between gap-2 text-[11px] font-bold">
                  <span>SISA TAGIHAN</span>
                  <span>{formatRp(receipt.remainingAmount)}</span>
                </div>
              ) : (
                <div className="flex justify-between gap-2 text-[11px] font-bold">
                  <span>STATUS</span>
                  <span>{receipt.statusLabel}</span>
                </div>
              )}
            </div>

            <div className="my-2.5 border-t border-dashed border-black" />

            {/* Footer */}
            <div className="text-center text-[10px]">
              <div>Terima kasih telah bermain di</div>
              <div className="font-bold">{receipt.tenantName}</div>
              <div className="mt-1 text-neutral-600">
                Simpan struk ini sebagai bukti pembayaran.
              </div>
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#212120]/15 bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="border border-[#212120]/30 bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#212120] hover:bg-[#EFF0EC]"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 bg-[#212120] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#E0FF4F] hover:bg-[#00434A]"
          >
            <Printer className="h-4 w-4" />
            Cetak Struk ({paperWidth})
          </button>
        </div>
      </div>
    </div>
  );
};
