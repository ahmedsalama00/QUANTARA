// Zero-dependency readers: CSV (RFC 4180-ish, auto delimiter) and XLSX (zip + sheet XML, via node:zlib).
// Both return { sheets: { [name]: { headers: string[], rows: object[] } } }.

import { inflateRawSync } from 'node:zlib';

// ---------------------------------------------------------------- CSV
export function parseCSV(text, { delimiter, sheetName = 'csv' } = {}) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const delim = delimiter ?? detectDelimiter(text);
  const rows = []; let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; } else field += ch; }
    else if (ch === '"') inQ = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const nonEmpty = rows.filter(r => r.some(c => c.trim() !== ''));
  if (!nonEmpty.length) return { sheets: { [sheetName]: { headers: [], rows: [] } } };
  const headers = nonEmpty[0].map((h, i) => (h.trim() || `col${i + 1}`));
  const out = nonEmpty.slice(1).map(r => Object.fromEntries(headers.map((h, i) => [h, coerce(r[i] ?? '')])));
  return { sheets: { [sheetName]: { headers, rows: out } } };
}
function detectDelimiter(text) {
  const head = text.split(/\r?\n/).slice(0, 5).join('\n');
  const cands = [',', ';', '\t', '|'];
  let best = ',', bestN = -1;
  for (const d of cands) { const n = (head.match(new RegExp('\\' + d, 'g')) || []).length; if (n > bestN) { bestN = n; best = d; } }
  return best;
}
export function coerce(v) {
  if (typeof v !== 'string') return v;
  const s = v.trim();
  if (s === '') return null;
  const num = s.replace(/,/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  if (/^-?\d+(\.\d+)?%$/.test(num)) return Number(num.slice(0, -1)) / 100;
  if (/^-?\d+(\.\d+)?$/.test(num)) return Number(num);
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
  return s;
}

// ---------------------------------------------------------------- XLSX (minimal, read-only)
export function parseXLSX(buffer) {
  const files = unzip(buffer);
  const dec = new TextDecoder();
  const read = name => (files.has(name) ? dec.decode(files.get(name)) : null);
  const shared = [];
  const ss = read('xl/sharedStrings.xml');
  if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => unescapeXml(t[1])).join(''));
  const wb = read('xl/workbook.xml') ?? '';
  const rels = read('xl/_rels/workbook.xml.rels') ?? '';
  const relMap = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => { const id = /Id="([^"]+)"/.exec(m[0])?.[1]; const target = /Target="([^"]+)"/.exec(m[0])?.[1]; return [id, target]; }));
  const sheets = {};
  const sheetTags = [...wb.matchAll(/<sheet\b[^>]*>/g)];
  for (const tag of sheetTags) {
    const name = unescapeXml(/name="([^"]+)"/.exec(tag[0])?.[1] ?? 'Sheet');
    const rid = /r:id="([^"]+)"/.exec(tag[0])?.[1];
    let target = relMap.get(rid) ?? 'worksheets/sheet1.xml';
    target = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\/?xl\//, '');
    const xml = read(target); if (!xml) continue;
    const grid = [];
    for (const rowM of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const cm of rowM[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1], inner = cm[2] ?? '';
        const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1] ?? null; const type = /t="([^"]+)"/.exec(attrs)?.[1];
        const col = ref ? colIndex(ref) : cells.length;
        let val = null;
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        if (type === 's') val = shared[Number(v)] ?? null;
        else if (type === 'inlineStr') val = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => unescapeXml(t[1])).join('');
        else if (type === 'b') val = v === '1';
        else if (v != null) { const n = Number(v); val = Number.isNaN(n) ? unescapeXml(v) : n; }
        cells[col] = val;
      }
      grid.push(cells);
    }
    const nonEmpty = grid.filter(r => r.some(c => c != null && String(c).trim() !== ''));
    if (!nonEmpty.length) { sheets[name] = { headers: [], rows: [] }; continue; }
    const width = Math.max(...nonEmpty.map(r => r.length));
    const headers = Array.from({ length: width }, (_, i) => { const h = nonEmpty[0][i]; return h == null || String(h).trim() === '' ? `col${i + 1}` : String(h).trim(); });
    sheets[name] = { headers, rows: nonEmpty.slice(1).map(r => Object.fromEntries(headers.map((h, i) => [h, typeof r[i] === 'string' ? coerce(r[i]) : (r[i] ?? null)]))) };
  }
  return { sheets };
}
function colIndex(letters) { let n = 0; for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
function unescapeXml(s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }

// minimal ZIP reader (central directory, stored or deflated entries)
export function unzip(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const out = new Map();
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip/xlsx file');
  const count = b.readUInt16LE(eocd + 10); let off = b.readUInt32LE(eocd + 16);
  for (let k = 0; k < count; k++) {
    if (b.readUInt32LE(off) !== 0x02014b50) throw new Error('bad central directory');
    const method = b.readUInt16LE(off + 10), csize = b.readUInt32LE(off + 20), nameLen = b.readUInt16LE(off + 28), extraLen = b.readUInt16LE(off + 30), commentLen = b.readUInt16LE(off + 32), local = b.readUInt32LE(off + 42);
    const name = b.toString('utf8', off + 46, off + 46 + nameLen);
    const lNameLen = b.readUInt16LE(local + 26), lExtraLen = b.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    const data = b.subarray(start, start + csize);
    out.set(name, method === 8 ? inflateRawSync(data) : method === 0 ? data : (() => { throw new Error('unsupported zip method ' + method); })());
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

export function parseTabular(nameOrType, data) {
  const ext = String(nameOrType).toLowerCase();
  if (ext.endsWith('.xlsx') || ext === 'xlsx' || ext.endsWith('.xlsm')) return parseXLSX(data);
  const text = typeof data === 'string' ? data : new TextDecoder().decode(data);
  return parseCSV(text, { sheetName: ext.replace(/^.*[\\/]/, '').replace(/\.(csv|tsv|txt)$/, '') || 'csv' });
}
