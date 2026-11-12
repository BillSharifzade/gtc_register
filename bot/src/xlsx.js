// Builds a styled .xlsx of course applications. No spreadsheet library:
// an .xlsx is a zip of XML parts, zipped here with fflate.
import { zipSync, strToU8 } from 'fflate';

const TZ_OFFSET_MS = 5 * 3600 * 1000; // Asia/Dushanbe, UTC+5, no DST

const COLUMNS = [
  { title: '№', width: 6, kind: 'center', get: (_, i) => i + 1 },
  { title: 'Дата и время', width: 18, kind: 'date', get: a => a.created_at },
  { title: 'Фамилия и имя', width: 30, kind: 'text', get: a => a.name },
  { title: 'Телефон', width: 20, kind: 'center', get: a => a.phone },
  { title: 'Эл. почта', width: 30, kind: 'text', get: a => a.email },
  { title: 'Компания', width: 26, kind: 'text', get: a => a.company },
  { title: 'Должность', width: 24, kind: 'text', get: a => a.position },
  { title: 'Формат', width: 11, kind: 'center', get: a => a.format },
  { title: 'Слушателей', width: 13, kind: 'center', get: a => a.seats },
  { title: 'Комментарий', width: 48, kind: 'text', get: a => a.comment },
];

// Style ids, matching the order of <cellXfs> below
const S = { title: 1, sub: 2, head: 3, text: 4, textAlt: 5, center: 6, centerAlt: 7, date: 8, dateAlt: 9 };

const esc = v => String(v ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const col = i => String.fromCharCode(65 + i);
const str = (ref, s, v) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
const num = (ref, s, v) => `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
const excelDate = ms => (ms + TZ_OFFSET_MS) / 86400000 + 25569;

export function formatLocal(ms) {
  const d = new Date(ms + TZ_OFFSET_MS);
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** @param apps rows sorted the way they should appear  @returns Uint8Array of the .xlsx file */
export function buildXlsx(apps, { course, now = Date.now() }) {
  const HEAD = 4;                       // header row number
  const last = HEAD + Math.max(apps.length, 1);
  const lastCol = col(COLUMNS.length - 1);
  const seats = apps.reduce((n, a) => n + (Number(a.seats) || 0), 0);

  const rows = [
    `<row r="1" ht="30" customHeight="1">${str('A1', S.title, `${course} — заявки`)}</row>`,
    `<row r="2" ht="18" customHeight="1">${str('A2', S.sub, `Выгружено ${formatLocal(now)} (Душанбе) · заявок: ${apps.length} · слушателей: ${seats}`)}</row>`,
    `<row r="${HEAD}" ht="26" customHeight="1">${COLUMNS.map((c, i) => str(col(i) + HEAD, S.head, c.title)).join('')}</row>`,
  ];
  apps.forEach((a, i) => {
    const r = HEAD + 1 + i, alt = i % 2 === 1;
    const cells = COLUMNS.map((c, ci) => {
      const ref = col(ci) + r, v = c.get(a, i);
      if (c.kind === 'date') return num(ref, alt ? S.dateAlt : S.date, excelDate(Number(v)).toFixed(6));
      const s = c.kind === 'center' ? (alt ? S.centerAlt : S.center) : (alt ? S.textAlt : S.text);
      return typeof v === 'number' ? num(ref, s, v) : str(ref, s, v);
    }).join('');
    rows.push(`<row r="${r}">${cells}</row>`);
  });
  if (!apps.length) rows.push(`<row r="${HEAD + 1}">${str('A' + (HEAD + 1), S.sub, 'Заявок пока нет')}</row>`);

  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${lastCol}${last}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${HEAD}" topLeftCell="A${HEAD + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="18"/>
<cols>${COLUMNS.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rows.join('')}</sheetData>
<autoFilter ref="A${HEAD}:${lastCol}${last}"/>
<mergeCells count="2"><mergeCell ref="A1:${lastCol}1"/><mergeCell ref="A2:${lastCol}2"/></mergeCells>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;

  const border = '<border><left style="thin"><color rgb="FFD5DAE0"/></left><right style="thin"><color rgb="FFD5DAE0"/></right><top style="thin"><color rgb="FFD5DAE0"/></top><bottom style="thin"><color rgb="FFD5DAE0"/></bottom><diagonal/></border>';
  const xf = (o, align) => `<xf numFmtId="${o.fmt ?? 0}" fontId="${o.font ?? 0}" fillId="${o.fill ?? 0}" borderId="${o.border ?? 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${o.fmt ? ' applyNumberFormat="1"' : ''}><alignment ${align}/></xf>`;
  const L = 'vertical="top" wrapText="1"', C = 'horizontal="center" vertical="top" wrapText="1"';
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="dd.mm.yyyy\\ hh:mm"/></numFmts>
<fonts count="4">
<font><sz val="11"/><color rgb="FF232323"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="16"/><color rgb="FF232323"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="10"/><color rgb="FF5C636F"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF21A80C"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF1F8EF"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${border}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="10">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
${xf({ font: 2 }, 'vertical="center"')}
${xf({ font: 3 }, 'vertical="center"')}
${xf({ font: 1, fill: 2, border: 1 }, 'horizontal="center" vertical="center" wrapText="1"')}
${xf({ border: 1 }, L)}
${xf({ border: 1, fill: 3 }, L)}
${xf({ border: 1 }, C)}
${xf({ border: 1, fill: 3 }, C)}
${xf({ border: 1, fmt: 164 }, C)}
${xf({ border: 1, fill: 3, fmt: 164 }, C)}
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const NS = 'http://schemas.openxmlformats.org';
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="Заявки" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Заявки'!$A$${HEAD}:$${lastCol}$${last}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'Заявки'!$${HEAD}:$${HEAD}</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': sheet,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}
