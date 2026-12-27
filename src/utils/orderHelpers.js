export const ORDER_STEPS = [
  'new',
  'awaiting_confirmation',
  'preparing',
  'shipped',
  'delivered',
  'completed',
];

const STATUS_TO_STEP = {
  new: 0,
  contacted: 1,
  awaiting_confirmation: 1,
  preparing: 2,
  shipped: 3,
  delivered: 4,
  completed: 5,
  done: 5,
  cancelled: -1,
};

const STATUS_BADGE_CLASS = {
  new: 'bg-amber-100 text-amber-800 border-amber-200',
  contacted: 'bg-sky-100 text-sky-800 border-sky-200',
  awaiting_confirmation: 'bg-sky-100 text-sky-800 border-sky-200',
  preparing: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  shipped: 'bg-purple-100 text-purple-800 border-purple-200',
  delivered: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  completed: 'bg-emerald-600 text-white border-emerald-700',
  done: 'bg-emerald-600 text-white border-emerald-700',
  cancelled: 'bg-red-100 text-red-700 border-red-200',
};

const FALLBACK_LABELS = {
  new: 'Yangi',
  contacted: 'Tasdiq kutilmoqda',
  awaiting_confirmation: 'Klient tasdiqi kutilmoqda',
  preparing: "Yig'ilmoqda",
  shipped: "Yo'lda",
  delivered: 'Yetkazildi',
  completed: 'Klient tasdiqladi',
  done: 'Yakunlandi',
  cancelled: 'Bekor qilindi',
};

export const getOrderStatusInfo = (status, t) => {
  const key = status || 'new';
  const normalized = key === 'contacted' ? 'awaiting_confirmation' : key === 'done' ? 'completed' : key;
  return {
    key: normalized,
    label: t?.orderStatus?.[normalized] || FALLBACK_LABELS[key] || FALLBACK_LABELS.new,
    badgeClass: STATUS_BADGE_CLASS[key] || STATUS_BADGE_CLASS.new,
    stepIndex: STATUS_TO_STEP[key] ?? 0,
    isCancelled: key === 'cancelled',
  };
};

export const formatOrderItemAmount = (item) =>
  ['kg', 'gr'].includes(item?.unit)
    ? `${item.amount_grams || 0} gr`
    : `${item.quantity || 1} ta`;

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Opens a clean, print-ready receipt window that the user can save directly as PDF.
 */
export const printOrderReceiptPdf = (order, t) => {
  if (!order || typeof window === 'undefined') return;
  const info = getOrderStatusInfo(order.status, t);
  const dateStr = order.created_at
    ? new Date(order.created_at).toLocaleString('uz-UZ')
    : '';

  const rowsHtml = (order.items || [])
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;">${idx + 1}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;font-weight:600;">${escapeHtml(item.product_name || '')}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:monospace;">${escapeHtml(formatOrderItemAmount(item))}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="uz">
<head>
  <meta charset="UTF-8" />
  <title>Buyurtma #${order.id} — 999 Premium Tools</title>
  <style>
    body { font-family: Arial, sans-serif; color: #121316; padding: 32px; max-width: 720px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #121316; padding-bottom: 16px; margin-bottom: 24px; }
    .badge { display: inline-block; background: #121316; color: #fff; font-weight: bold; padding: 6px 12px; border-radius: 10px; font-size: 16px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 24px; background: #f8f7f4; padding: 16px; border-radius: 12px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 14px; }
    th { text-align: left; background: #121316; color: #fff; padding: 10px 8px; font-size: 12px; text-transform: uppercase; }
    .footer { margin-top: 32px; font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 12px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <span class="badge">999</span>
      <div style="font-size:20px;font-weight:800;margin-top:8px;">999 Premium Tools</div>
      <div style="font-size:12px;color:#6b7280;">Toshkent · Chilonzor 12-kvartal, 1-dom · +998 93 595 90 90</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:18px;font-weight:800;">Buyurtma #${order.id}</div>
      <div style="font-size:12px;color:#6b7280;margin-top:4px;">${escapeHtml(dateStr)}</div>
      <div style="margin-top:6px;font-size:12px;font-weight:700;">${escapeHtml(info.label)}</div>
    </div>
  </div>
  <div class="meta">
    <div><strong>Mijoz:</strong> ${escapeHtml(order.customer_name || '')}</div>
    <div><strong>Telefon:</strong> ${escapeHtml(order.customer_phone || '')}</div>
    ${order.customer_telegram ? `<div><strong>Telegram:</strong> ${escapeHtml(order.customer_telegram)}</div>` : ''}
    ${order.delivery_address ? `<div><strong>Manzil:</strong> ${escapeHtml(order.delivery_address)}</div>` : ''}
    ${order.handled_by ? `<div><strong>Menejer:</strong> ${escapeHtml(order.handled_by)}</div>` : ''}
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:40px;">#</th>
        <th>Mahsulot</th>
        <th style="text-align:right;width:120px;">Miqdor</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${order.message ? `<div style="margin-top:20px;padding:12px;border:1px solid #e5e7eb;border-radius:10px;font-size:13px;"><strong>Izoh:</strong> ${escapeHtml(order.message)}</div>` : ''}
  <div class="footer">
    999 Premium Tools — Professional zargarlik uskunalari va asboblari · https://999premiumtools.com
  </div>
  <div class="no-print" style="margin-top:24px;text-align:center;">
    <button onclick="window.print()" style="background:#C81E2B;color:#fff;border:0;padding:12px 24px;border-radius:999px;font-weight:700;cursor:pointer;">PDF sifatida saqlash / Chop etish</button>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=800,height=900');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
};
