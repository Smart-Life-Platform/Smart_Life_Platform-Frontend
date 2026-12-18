export const EXPORT_HEADERS = ['Date', 'Type', 'Category', 'Description', 'Amount, ₴'];

export const buildExportRows = (records, categories) => {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return [...records]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((r) => ({
      date: String(r.date).slice(0, 10),
      type: r.type === 'income' ? 'Income' : 'Expense',
      category: names.get(r.category_id) || '',
      description: r.description || '',
      amount: (r.type === 'income' ? 1 : -1) * Number(r.amount),
    }));
};

export const exportFileName = (period, ext) => `transactions-${period || 'all'}.${ext}`;

const safeText = (value) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
const csvCell = (value) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export const toCsv = (rows) => {
  const lines = [EXPORT_HEADERS.map(csvCell).join(',')];
  rows.forEach((r) => {
    lines.push([
      r.date, r.type, csvCell(safeText(r.category)), csvCell(safeText(r.description)), r.amount.toFixed(2),
    ].join(','));
  });
  return `\uFEFF${lines.join('\r\n')}\r\n`; // BOM, щоб Excel правильно читав кирилицю
};


const utf8 = (text) => (typeof TextEncoder !== 'undefined'
  ? new TextEncoder().encode(text)
  : Uint8Array.from(unescape(encodeURIComponent(text)), (c) => c.charCodeAt(0)));

const stripControl = (text) => Array.from(text, (ch) => {
  const code = ch.charCodeAt(0);
  return code < 32 && code !== 9 && code !== 10 && code !== 13 ? ' ' : ch;
}).join('');
const xml = (s) => stripControl(String(s)).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const excelDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000) + 25569;
};

const textCell = (ref, value, style = 0) =>
  `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xml(value)}</t></is></c>`;

const sheetXml = (rows) => {
  const body = [`<row r="1">${EXPORT_HEADERS.map((h, i) => textCell(`${'ABCDE'[i]}1`, h, 1)).join('')}</row>`];
  rows.forEach((r, i) => {
    const n = i + 2;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(r.date)
      ? `<c r="A${n}" s="2"><v>${excelDate(r.date)}</v></c>`
      : textCell(`A${n}`, r.date);
    body.push(`<row r="${n}">${date}${textCell(`B${n}`, r.type)}${textCell(`C${n}`, r.category)}${textCell(`D${n}`, r.description)}<c r="E${n}" s="3"><v>${r.amount}</v></c></row>`);
  });
  const last = rows.length + 1;
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + '<cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="2" width="10" customWidth="1"/>'
    + '<col min="3" max="3" width="24" customWidth="1"/><col min="4" max="4" width="40" customWidth="1"/><col min="5" max="5" width="14" customWidth="1"/></cols>'
    + `<sheetData>${body.join('')}</sheetData>`
    + `<autoFilter ref="A1:E${last}"/>`
    + '</worksheet>';
};

const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
  + '</styleSheet>';

const FILES = (rows) => [
  ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
  ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Transactions" sheetId="1" r:id="rId1"/></sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
  ['xl/styles.xml', STYLES],
  ['xl/worksheets/sheet1.xml', sheetXml(rows)],
];

let crcTable;
const crc32 = (bytes) => {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

const zipStore = (files) => {
  const entries = files.map(([name, text]) => ({ name: utf8(name), data: utf8(text) }));
  const DOS_TIME = 0; const DOS_DATE = (46 << 9) | (1 << 5) | 1; // 2026-01-01, значення довільне
  let size = 22;
  entries.forEach((e) => { size += 30 + e.name.length + e.data.length + 46 + e.name.length; });
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let pos = 0;
  const offsets = [];
  entries.forEach((e) => {
    e.crc = crc32(e.data);
    offsets.push(pos);
    view.setUint32(pos, 0x04034b50, true); view.setUint16(pos + 4, 20, true); view.setUint16(pos + 6, 0x0800, true); // UTF-8 імена
    view.setUint16(pos + 8, 0, true); view.setUint16(pos + 10, DOS_TIME, true); view.setUint16(pos + 12, DOS_DATE, true);
    view.setUint32(pos + 14, e.crc, true); view.setUint32(pos + 18, e.data.length, true); view.setUint32(pos + 22, e.data.length, true);
    view.setUint16(pos + 26, e.name.length, true); view.setUint16(pos + 28, 0, true);
    out.set(e.name, pos + 30); out.set(e.data, pos + 30 + e.name.length);
    pos += 30 + e.name.length + e.data.length;
  });
  const centralStart = pos;
  entries.forEach((e, i) => {
    view.setUint32(pos, 0x02014b50, true); view.setUint16(pos + 4, 20, true); view.setUint16(pos + 6, 20, true); view.setUint16(pos + 8, 0x0800, true);
    view.setUint16(pos + 10, 0, true); view.setUint16(pos + 12, DOS_TIME, true); view.setUint16(pos + 14, DOS_DATE, true);
    view.setUint32(pos + 16, e.crc, true); view.setUint32(pos + 20, e.data.length, true); view.setUint32(pos + 24, e.data.length, true);
    view.setUint16(pos + 28, e.name.length, true); view.setUint32(pos + 42, offsets[i], true);
    out.set(e.name, pos + 46);
    pos += 46 + e.name.length;
  });
  view.setUint32(pos, 0x06054b50, true); view.setUint16(pos + 8, entries.length, true); view.setUint16(pos + 10, entries.length, true);
  view.setUint32(pos + 12, pos - centralStart, true); view.setUint32(pos + 16, centralStart, true);
  return out;
};

export const toXlsxBytes = (rows) => zipStore(FILES(rows));

// ---------- завантаження ----------
export const downloadBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const exportTransactions = (format, records, categories, period) => {
  const rows = buildExportRows(records, categories);
  if (format === 'xlsx') {
    downloadBlob(new Blob([toXlsxBytes(rows)], { type: XLSX_TYPE }), exportFileName(period, 'xlsx'));
  } else {
    downloadBlob(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }), exportFileName(period, 'csv'));
  }
};
