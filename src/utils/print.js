export const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const BASE_STYLE = `
  * { box-sizing: border-box; }
  body { font-family: 'Times New Roman', serif; color: #000; font-size: 12pt; margin: 0; line-height: 1.5; }
  h1 { font-size: 14pt; margin: 0; text-align: center; }
  .kop { text-align: center; border-bottom: 3px double #000; padding-bottom: 8px; margin-bottom: 18px; }
  .kop p { margin: 0; font-size: 10.5pt; }
  table.data { width: 100%; border-collapse: collapse; font-size: 10.5pt; margin-top: 12px; }
  table.data th, table.data td { border: 1px solid #000; padding: 4px 6px; vertical-align: top; }
  table.data th { background: #eee; }
  .right { text-align: right; }
  .center { text-align: center; }
  .nowrap { white-space: nowrap; }
  @page { margin: 2cm; }
`;

/** Kop surat dari profil RT/RW (settings.site). */
export const kopHtml = (site) => `
  <div class="kop">
    <h1>${escapeHtml(site.nama)}</h1>
    <p>${escapeHtml(site.wilayah)}</p>
    <p>${escapeHtml(site.alamat)} · Telp. ${escapeHtml(site.telepon)}</p>
  </div>`;

/** Nama Ketua RT dummy untuk tanda tangan di surat. */
export const DUMMY_KETUA = 'Imam Satrianta';

/** Stempel bundar (dummy) berisi nama dan wilayah RT/RW. */
export const stampSvg = (site, label = 'KETUA RT') => `
  <svg class="stamp" viewBox="0 0 140 140" width="118" height="118" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <path id="stamp-top" d="M 20,70 A 50,50 0 0 1 120,70" />
      <path id="stamp-bottom" d="M 12,70 A 58,58 0 0 0 128,70" />
    </defs>
    <g fill="none" stroke="#1d3fa8" >
      <circle cx="70" cy="70" r="66" stroke-width="3" />
      <circle cx="70" cy="70" r="61" stroke-width="1" />
      <circle cx="70" cy="70" r="42" stroke-width="1.2" />
    </g>
    <g fill="#1d3fa8" font-family="Arial, Helvetica, sans-serif" font-weight="bold">
      <text font-size="10"><textPath href="#stamp-top" startOffset="50%" text-anchor="middle" textLength="140" lengthAdjust="spacingAndGlyphs">${escapeHtml(String(site.nama || '').toUpperCase())}</textPath></text>
      <text font-size="8"><textPath href="#stamp-bottom" startOffset="50%" text-anchor="middle" textLength="150" lengthAdjust="spacingAndGlyphs">${escapeHtml(String(site.wilayah || '').toUpperCase())}</textPath></text>
      <text x="70" y="60" font-size="9" text-anchor="middle">★ ★ ★</text>
      <text x="70" y="76" font-size="13" text-anchor="middle">${escapeHtml(label)}</text>
      <text x="70" y="90" font-size="7" text-anchor="middle">STEMPEL RESMI</text>
    </g>
  </svg>`;

/** Tanda tangan tulisan tangan (dummy). */
export const signatureSvg = (nama) => `
  <svg class="signature" viewBox="0 0 200 70" width="170" height="60" xmlns="http://www.w3.org/2000/svg">
    <text x="12" y="42" fill="#0b1f6b" font-size="30" transform="rotate(-6 100 35)"
      font-family="'Segoe Script', 'Brush Script MT', 'Lucida Handwriting', cursive">${escapeHtml(String(nama).split(' ')[0])}</text>
    <path d="M 8,55 C 50,48 90,62 130,46 S 180,30 195,40" fill="none" stroke="#0b1f6b" stroke-width="1.8" stroke-linecap="round" />
  </svg>`;

// Tampilan pratinjau di layar: kertas A4 di atas latar abu-abu dengan toolbar; tidak ikut tercetak.
const PREVIEW_STYLE = `
  @media screen {
    html { background: #e5e7eb; }
    body { padding: 72px 16px 32px; }
    .sheet { width: 21cm; min-height: 29.7cm; margin: 0 auto; padding: 2cm; background: #fff; box-shadow: 0 4px 24px rgba(0,0,0,.15); }
  }
  .preview-bar {
    position: fixed; inset: 0 0 auto 0; z-index: 10; display: flex; align-items: center; gap: 8px;
    padding: 10px 16px; background: #111827; color: #fff; font: 14px system-ui, sans-serif;
  }
  .preview-bar strong { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .preview-bar button { border: 0; border-radius: 8px; padding: 8px 16px; font: 600 14px system-ui, sans-serif; cursor: pointer; }
  .preview-bar .print { background: #16a34a; color: #fff; }
  .preview-bar .close { background: #374151; color: #fff; }
  @media print { .preview-bar { display: none; } }
`;

const documentHtml = (title, bodyHtml, extraStyle, preview) => `<!doctype html><html lang="id"><head><meta charset="utf-8">
  <title>${escapeHtml(title)}</title><style>${BASE_STYLE}${extraStyle}${preview ? PREVIEW_STYLE : ''}</style></head><body>
  ${preview ? `<div class="preview-bar"><strong>Pratinjau: ${escapeHtml(title)}</strong>
    <button type="button" class="print" id="btn-print">🖨 Cetak</button><button type="button" class="close" id="btn-close">Tutup</button></div>` : ''}
  <div class="sheet">${bodyHtml}</div></body></html>`;

/** Cetak lewat iframe tersembunyi; dipakai bila tab pratinjau diblokir browser. */
function printInFrame(title, bodyHtml, extraStyle) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(documentHtml(title, bodyHtml, extraStyle, false));
  doc.close();
  frame.contentWindow.focus();
  frame.contentWindow.print();
  setTimeout(() => frame.remove(), 1000);
}

/** Buka pratinjau cetak di tab baru; pengguna menekan "Cetak" setelah memeriksa isinya. */
export function printDocument(title, bodyHtml, extraStyle = '') {
  const win = window.open('', '_blank');
  if (!win) {
    printInFrame(title, bodyHtml, extraStyle);
    return;
  }
  const doc = win.document;
  doc.open();
  doc.write(documentHtml(title, bodyHtml, extraStyle, true));
  doc.close();
  // CSP aplikasi (script-src 'self') ikut berlaku di tab ini, jadi tombol dipasang dari sini, bukan lewat script inline.
  doc.getElementById('btn-print').addEventListener('click', () => win.print());
  doc.getElementById('btn-close').addEventListener('click', () => win.close());
  win.focus();
}

/** Ambil semua halaman data agar yang dicetak tidak terpotong oleh paginasi tampilan. */
export async function fetchAllPages(listFn, filters) {
  const rows = [];
  let page = 1;
  let totalPages = 1;
  do {
    const res = await listFn({ ...filters, page, limit: 100 });
    rows.push(...res.data);
    totalPages = res.meta.total_pages;
    page++;
  } while (page <= totalPages);
  return rows;
}
