import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates /public/Manual_Desk_Racer_MRU.pdf
 * Pure PDF 1.4 vector generator with WinAnsi Spanish encoding, custom vector
 * MRU graphs, tables, keycaps, callout cards, headers, footers, and pagination.
 */

const PAGE_W = 595.28; // A4 width (pt)
const PAGE_H = 841.89; // A4 height (pt)
const MARGIN_L = 48;
const MARGIN_R = 48;
const CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R; // ~499.28 pt
const TOP_Y = PAGE_H - 64;
const BOTTOM_Y = 58;

// Colors (0..1 RGB)
const C = {
  navy: [0.055, 0.09, 0.165],
  slate900: [0.059, 0.09, 0.165],
  slate700: [0.2, 0.255, 0.333],
  slate500: [0.392, 0.455, 0.545],
  slate300: [0.796, 0.835, 0.882],
  slate100: [0.945, 0.961, 0.976],
  slate50: [0.973, 0.98, 0.988],
  white: [1, 1, 1],
  azure: [0.008, 0.518, 0.78],
  azureLight: [0.878, 0.949, 0.996],
  amber: [0.851, 0.467, 0.024],
  amberLight: [0.996, 0.953, 0.78],
  emerald: [0.02, 0.588, 0.412],
  emeraldLight: [0.82, 0.98, 0.898],
  red: [0.863, 0.149, 0.149],
  redLight: [0.996, 0.886, 0.886],
};

// WinAnsi character mapping for non-ASCII Spanish & math glyphs
const WINANSI_MAP = {
  0x20ac: 0x80, // €
  0x201a: 0x82,
  0x201e: 0x84,
  0x2026: 0x85, // …
  0x2020: 0x86,
  0x2021: 0x87,
  0x2030: 0x89,
  0x2039: 0x8b,
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x2122: 0x99,
  0x203a: 0x9b,
};

function sanitizeForPdf(text) {
  return String(text ?? '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↑/g, '^')
    .replace(/↓/g, 'v')
    .replace(/↔/g, '<->')
    .replace(/−/g, '-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=')
    .replace(/⇒/g, '=>')
    .replace(/·/g, '\u00b7')
    .replace(/×/g, '\u00d7')
    .replace(/÷/g, '\u00f7')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₀/g, '0')
    .replace(/ₚ/g, 'P')
    .replace(/ⱼ/g, 'J')
    .replace(/Δ/g, 'Delta ')
    .replace(/★/g, '*')
    .replace(/♥/g, '+')
    .replace(/⤢/g, '[+]')
    .replace(/🔍\+/g, '[Zoom +]')
    .replace(/🔍-/g, '[Zoom -]');
}

function encodePdfLiteral(str) {
  const clean = sanitizeForPdf(str);
  let out = '(';
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    let byte = 0x3f; // '?'
    if (code >= 0x20 && code <= 0x7e) {
      byte = code;
    } else if (code >= 0xa0 && code <= 0xff) {
      byte = code;
    } else if (WINANSI_MAP[code] !== undefined) {
      byte = WINANSI_MAP[code];
    } else if (code === 0x0a || code === 0x09) {
      byte = 0x20;
    }
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += '\\' + String.fromCharCode(byte);
    } else if (byte >= 0x20 && byte <= 0x7e) {
      out += String.fromCharCode(byte);
    } else {
      out += '\\' + byte.toString(8).padStart(3, '0');
    }
  }
  out += ')';
  return out;
}

// Approximate Helvetica / Courier glyph width metrics (em units)
function estimateTextWidth(text, fontSize, fontKey = 'F1') {
  const clean = sanitizeForPdf(text);
  const isMono = fontKey === 'F4' || fontKey === 'F5';
  const isBold = fontKey === 'F2' || fontKey === 'F5';
  if (isMono) {
    return clean.length * fontSize * 0.6;
  }
  let units = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if ('ilIjtf.,:;\'|! '.includes(ch)) units += 0.28;
    else if ('r-()[]/"'.includes(ch)) units += 0.36;
    else if ('mwMW@%'.includes(ch)) units += 0.84;
    else if (ch >= 'A' && ch <= 'Z') units += 0.67;
    else if (ch >= '0' && ch <= '9') units += 0.56;
    else units += 0.53;
  }
  return units * fontSize * (isBold ? 1.055 : 1.0);
}

function wrapText(text, maxWidth, fontSize, fontKey = 'F1') {
  const paragraphs = String(text).split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (estimateTextWidth(candidate, fontSize, fontKey) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

class PdfDoc {
  constructor() {
    this.pages = [];
    this.currentOps = [];
    this.y = TOP_Y;
    this.isCover = false;
  }

  newPage(isCover = false) {
    if (this.currentOps.length > 0) {
      this.pages.push({ ops: this.currentOps, isCover: this.isCover });
    }
    this.currentOps = [];
    this.isCover = isCover;
    this.y = isCover ? PAGE_H - 42 : TOP_Y;
  }

  ensureSpace(neededPt) {
    if (this.y - neededPt < BOTTOM_Y) {
      this.newPage(false);
      return true;
    }
    return false;
  }

  rgb(col) {
    return `${col[0].toFixed(3)} ${col[1].toFixed(3)} ${col[2].toFixed(3)}`;
  }

  setFill(col) {
    this.currentOps.push(`${this.rgb(col)} rg`);
  }

  setStroke(col) {
    this.currentOps.push(`${this.rgb(col)} RG`);
  }

  rect(x, y, w, h, fillCol = null, strokeCol = null, lineW = 0.75) {
    this.currentOps.push('q');
    if (fillCol) this.setFill(fillCol);
    if (strokeCol) {
      this.setStroke(strokeCol);
      this.currentOps.push(`${lineW.toFixed(2)} w`);
    }
    this.currentOps.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
    if (fillCol && strokeCol) this.currentOps.push('B');
    else if (fillCol) this.currentOps.push('f');
    else if (strokeCol) this.currentOps.push('S');
    this.currentOps.push('Q');
  }

  roundRect(x, y, w, h, r, fillCol = null, strokeCol = null, lineW = 0.75) {
    const rad = Math.min(r, w / 2, h / 2);
    const k = 0.5522847498 * rad;
    const x2 = x + w;
    const y2 = y + h;
    this.currentOps.push('q');
    if (fillCol) this.setFill(fillCol);
    if (strokeCol) {
      this.setStroke(strokeCol);
      this.currentOps.push(`${lineW.toFixed(2)} w`);
    }
    this.currentOps.push(`${(x + rad).toFixed(2)} ${y.toFixed(2)} m`);
    this.currentOps.push(`${(x2 - rad).toFixed(2)} ${y.toFixed(2)} l`);
    this.currentOps.push(`${(x2 - rad + k).toFixed(2)} ${y.toFixed(2)} ${x2.toFixed(2)} ${(y + rad - k).toFixed(2)} ${x2.toFixed(2)} ${(y + rad).toFixed(2)} c`);
    this.currentOps.push(`${x2.toFixed(2)} ${(y2 - rad).toFixed(2)} l`);
    this.currentOps.push(`${x2.toFixed(2)} ${(y2 - rad + k).toFixed(2)} ${(x2 - rad + k).toFixed(2)} ${y2.toFixed(2)} ${(x2 - rad).toFixed(2)} ${y2.toFixed(2)} c`);
    this.currentOps.push(`${(x + rad).toFixed(2)} ${y2.toFixed(2)} l`);
    this.currentOps.push(`${(x + rad - k).toFixed(2)} ${y2.toFixed(2)} ${x.toFixed(2)} ${(y2 - rad + k).toFixed(2)} ${x.toFixed(2)} ${(y2 - rad).toFixed(2)} c`);
    this.currentOps.push(`${x.toFixed(2)} ${(y + rad).toFixed(2)} l`);
    this.currentOps.push(`${x.toFixed(2)} ${(y + rad - k).toFixed(2)} ${(x + rad - k).toFixed(2)} ${y.toFixed(2)} ${(x + rad).toFixed(2)} ${y.toFixed(2)} c`);
    this.currentOps.push('h');
    if (fillCol && strokeCol) this.currentOps.push('B');
    else if (fillCol) this.currentOps.push('f');
    else if (strokeCol) this.currentOps.push('S');
    this.currentOps.push('Q');
  }

  line(x1, y1, x2, y2, col = C.slate300, lineW = 0.75, dash = null) {
    this.currentOps.push('q');
    this.setStroke(col);
    this.currentOps.push(`${lineW.toFixed(2)} w`);
    if (dash) this.currentOps.push(`[${dash.join(' ')}] 0 d`);
    this.currentOps.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    this.currentOps.push('Q');
  }

  circle(cx, cy, r, fillCol = null, strokeCol = null, lineW = 1.0) {
    const k = 0.5522847498 * r;
    this.currentOps.push('q');
    if (fillCol) this.setFill(fillCol);
    if (strokeCol) {
      this.setStroke(strokeCol);
      this.currentOps.push(`${lineW.toFixed(2)} w`);
    }
    this.currentOps.push(`${(cx + r).toFixed(2)} ${cy.toFixed(2)} m`);
    this.currentOps.push(`${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c`);
    this.currentOps.push(`${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c`);
    this.currentOps.push(`${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c`);
    this.currentOps.push(`${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c`);
    this.currentOps.push('h');
    if (fillCol && strokeCol) this.currentOps.push('B');
    else if (fillCol) this.currentOps.push('f');
    else if (strokeCol) this.currentOps.push('S');
    this.currentOps.push('Q');
  }

  text(str, x, y, fontKey = 'F1', size = 10, col = C.slate900) {
    this.currentOps.push('BT');
    this.currentOps.push(`/${fontKey} ${size.toFixed(2)} Tf`);
    this.setFill(col);
    this.currentOps.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`);
    this.currentOps.push(`${encodePdfLiteral(str)} Tj`);
    this.currentOps.push('ET');
  }

  textRight(str, rightX, y, fontKey = 'F1', size = 10, col = C.slate900) {
    const w = estimateTextWidth(str, size, fontKey);
    this.text(str, rightX - w, y, fontKey, size, col);
  }

  textCenter(str, centerX, y, fontKey = 'F1', size = 10, col = C.slate900) {
    const w = estimateTextWidth(str, size, fontKey);
    this.text(str, centerX - w / 2, y, fontKey, size, col);
  }

  sectionHeading(numStr, title, subtitle = '') {
    this.ensureSpace(64);
    this.y -= 8;
    this.text(numStr, MARGIN_L, this.y, 'F5', 9.5, C.azure);
    this.y -= 18;
    this.text(title, MARGIN_L, this.y, 'F2', 16.5, C.slate900);
    this.y -= 6;
    this.line(MARGIN_L, this.y, PAGE_W - MARGIN_R, this.y, C.slate300, 0.8);
    if (subtitle) {
      this.y -= 15;
      this.text(subtitle, MARGIN_L, this.y, 'F3', 9.5, C.slate500);
    }
    this.y -= 16;
  }

  subHeading(title, col = C.slate900) {
    this.ensureSpace(34);
    this.y -= 4;
    this.text(title, MARGIN_L, this.y, 'F2', 12, col);
    this.y -= 15;
  }

  paragraph(txt, opts = {}) {
    const size = opts.size || 9.8;
    const fontKey = opts.fontKey || 'F1';
    const col = opts.col || C.slate700;
    const leading = opts.leading || size * 1.45;
    const x = opts.x ?? MARGIN_L;
    const width = opts.width ?? CONTENT_W - (x - MARGIN_L);
    const lines = wrapText(txt, width, size, fontKey);
    for (const line of lines) {
      if (line === '') {
        this.y -= leading * 0.55;
        continue;
      }
      this.ensureSpace(leading + 4);
      this.text(line, x, this.y, fontKey, size, col);
      this.y -= leading;
    }
    this.y -= opts.after ?? 4;
  }

  bullet(lead, body, opts = {}) {
    const size = opts.size || 9.6;
    const leading = size * 1.44;
    const x = opts.x ?? MARGIN_L + 10;
    const width = PAGE_W - MARGIN_R - x - 4;
    const full = lead ? `${lead}: ${body}` : body;
    const lines = wrapText(full, width, size, 'F1');
    this.ensureSpace(leading * Math.min(2, lines.length) + 4);
    this.circle(x - 6, this.y + 3.2, 2.0, opts.dotCol || C.azure, null);
    for (let i = 0; i < lines.length; i++) {
      if (i > 0) this.ensureSpace(leading + 2);
      if (i === 0 && lead) {
        const prefix = `${lead}:`;
        const rest = lines[0].slice(prefix.length);
        this.text(prefix, x, this.y, 'F2', size, C.slate900);
        const pw = estimateTextWidth(prefix, size, 'F2');
        this.text(rest, x + pw, this.y, 'F1', size, C.slate700);
      } else {
        this.text(lines[i], x, this.y, 'F1', size, C.slate700);
      }
      this.y -= leading;
    }
    this.y -= 2.5;
  }

  callout(title, body, tone = 'info') {
    const palette =
      tone === 'warn'
        ? { bg: C.amberLight, border: C.amber, title: C.amber }
        : tone === 'good'
          ? { bg: C.emeraldLight, border: C.emerald, title: C.emerald }
          : tone === 'bad'
            ? { bg: C.redLight, border: C.red, title: C.red }
            : { bg: C.azureLight, border: C.azure, title: C.azure };

    const padX = 12;
    const padY = 10;
    const textW = CONTENT_W - padX * 2;
    const bodyLines = wrapText(body, textW, 9.4, 'F1');
    const h = padY * 2 + 14 + bodyLines.length * 13.5;

    this.ensureSpace(h + 10);
    const boxY = this.y - h;
    this.roundRect(MARGIN_L, boxY, CONTENT_W, h, 5, palette.bg, palette.border, 0.85);
    this.text(title, MARGIN_L + padX, this.y - padY - 9, 'F2', 10, palette.title);
    let cy = this.y - padY - 24;
    for (const ln of bodyLines) {
      this.text(ln, MARGIN_L + padX, cy, 'F1', 9.4, C.slate900);
      cy -= 13.5;
    }
    this.y = boxY - 12;
  }

  table(headers, rows, colWidths) {
    const padX = 7;
    const headerH = 22;
    const rowLeading = 12.5;

    const drawHeader = () => {
      this.roundRect(MARGIN_L, this.y - headerH, CONTENT_W, headerH, 4, C.navy, null);
      let cx = MARGIN_L;
      for (let c = 0; c < headers.length; c++) {
        this.text(headers[c], cx + padX, this.y - 14.5, 'F2', 8.8, C.white);
        cx += colWidths[c];
      }
      this.y -= headerH;
    };

    this.ensureSpace(headerH + 30);
    drawHeader();

    for (let r = 0; r < rows.length; r++) {
      const cells = rows[r];
      const wrappedCells = cells.map((cell, c) =>
        wrapText(cell, colWidths[c] - padX * 2, 8.8, c === 0 ? 'F2' : 'F1')
      );
      const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
      const rowH = maxLines * rowLeading + 10;

      if (this.y - rowH < BOTTOM_Y) {
        this.newPage(false);
        drawHeader();
      }

      const bg = r % 2 === 0 ? C.white : C.slate50;
      this.rect(MARGIN_L, this.y - rowH, CONTENT_W, rowH, bg, C.slate300, 0.45);
      let cx = MARGIN_L;
      for (let c = 0; c < cells.length; c++) {
        const fontK = c === 0 ? 'F2' : 'F1';
        const col = c === 0 ? C.slate900 : C.slate700;
        let ty = this.y - 13;
        for (const ln of wrappedCells[c]) {
          this.text(ln, cx + padX, ty, fontK, 8.8, col);
          ty -= rowLeading;
        }
        cx += colWidths[c];
      }
      this.y -= rowH;
    }
    this.y -= 10;
  }

  buildPdfBuffer() {
    if (this.currentOps.length > 0) {
      this.pages.push({ ops: this.currentOps, isCover: this.isCover });
    }

    // Add running headers & footers on content pages (pages 2..N)
    const totalPages = this.pages.length;
    const finalizedStreams = this.pages.map((page, idx) => {
      const pageNum = idx + 1;
      const ops = [...page.ops];
      if (!page.isCover) {
        const headY = PAGE_H - 34;
        ops.push('q');
        ops.push(`${this.rgb(C.slate300)} RG 0.60 w`);
        ops.push(`${MARGIN_L.toFixed(2)} ${(headY - 6).toFixed(2)} m ${(PAGE_W - MARGIN_R).toFixed(2)} ${(headY - 6).toFixed(2)} l S`);
        ops.push('Q');
        ops.push(`BT /F2 8.20 Tf ${this.rgb(C.slate700)} rg 1 0 0 1 ${MARGIN_L.toFixed(2)} ${headY.toFixed(2)} Tm ${encodePdfLiteral('Desk Racer · Manual Profesional de Cinemática (MRU)')} Tj ET`);
        const rightLabel = 'Autopista MRU · Edición Aula y PWA';
        const rw = estimateTextWidth(rightLabel, 8.2, 'F1');
        ops.push(`BT /F1 8.20 Tf ${this.rgb(C.slate500)} rg 1 0 0 1 ${(PAGE_W - MARGIN_R - rw).toFixed(2)} ${headY.toFixed(2)} Tm ${encodePdfLiteral(rightLabel)} Tj ET`);

        const footY = 30;
        ops.push('q');
        ops.push(`${this.rgb(C.slate300)} RG 0.60 w`);
        ops.push(`${MARGIN_L.toFixed(2)} ${(footY + 11).toFixed(2)} m ${(PAGE_W - MARGIN_R).toFixed(2)} ${(footY + 11).toFixed(2)} l S`);
        ops.push('Q');
        ops.push(`BT /F1 8.20 Tf ${this.rgb(C.slate500)} rg 1 0 0 1 ${MARGIN_L.toFixed(2)} ${footY.toFixed(2)} Tm ${encodePdfLiteral('Documentación oficial · Secundaria 2º y 3º · Modo Ahorro de Batería y PWA')} Tj ET`);
        const pLabel = `Página ${pageNum} de ${totalPages}`;
        const pw = estimateTextWidth(pLabel, 8.2, 'F2');
        ops.push(`BT /F2 8.20 Tf ${this.rgb(C.slate700)} rg 1 0 0 1 ${(PAGE_W - MARGIN_R - pw).toFixed(2)} ${footY.toFixed(2)} Tm ${encodePdfLiteral(pLabel)} Tj ET`);
      } else {
        const footY = 28;
        const pLabel = `Página 1 de ${totalPages}`;
        const pw = estimateTextWidth(pLabel, 8.5, 'F1');
        ops.push(`BT /F1 8.50 Tf ${this.rgb(C.slate500)} rg 1 0 0 1 ${(PAGE_W - MARGIN_R - pw).toFixed(2)} ${footY.toFixed(2)} Tm ${encodePdfLiteral(pLabel)} Tj ET`);
      }
      return ops.join('\n');
    });

    // Assemble PDF objects:
    // 1: Catalog, 2: Pages, 3..7: Fonts (F1..F5), then Page + Content pairs
    const objects = [];
    const addObj = (body) => {
      objects.push(body);
      return objects.length;
    };

    addObj(''); // placeholder 1: Catalog
    addObj(''); // placeholder 2: Pages

    const fontDefs = [
      ['F1', 'Helvetica'],
      ['F2', 'Helvetica-Bold'],
      ['F3', 'Helvetica-Oblique'],
      ['F4', 'Courier'],
      ['F5', 'Courier-Bold'],
    ];
    const fontObjIds = {};
    for (const [key, baseFont] of fontDefs) {
      fontObjIds[key] = addObj(
        `<< /Type /Font /Subtype /Type1 /BaseFont /${baseFont} /Encoding /WinAnsiEncoding >>`
      );
    }

    const fontDictStr = Object.entries(fontObjIds)
      .map(([k, id]) => `/${k} ${id} 0 R`)
      .join(' ');

    const pageObjIds = [];
    for (const streamText of finalizedStreams) {
      const streamBytes = Buffer.byteLength(streamText, 'latin1');
      const contentId = addObj(
        `<< /Length ${streamBytes} >>\nstream\n${streamText}\nendstream`
      );
      const pageId = addObj(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << ${fontDictStr} >> >> /Contents ${contentId} 0 R >>`
      );
      pageObjIds.push(pageId);
    }

    objects[0] = `<< /Type /Catalog /Pages 2 0 R >>`;
    objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;

    const chunks = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'];
    const offsets = [0];
    let byteCursor = Buffer.byteLength(chunks[0], 'latin1');

    for (let i = 0; i < objects.length; i++) {
      offsets.push(byteCursor);
      const entry = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
      chunks.push(entry);
      byteCursor += Buffer.byteLength(entry, 'latin1');
    }

    const xrefOffset = byteCursor;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(xref, trailer);

    return Buffer.from(chunks.join(''), 'latin1');
  }
}

// =========================================================================
// CUSTOM VECTOR DIAGRAMS FOR PDF
// =========================================================================

function drawCoverSchematic(doc, x, y, w, h) {
  doc.roundRect(x, y, w, h, 8, C.slate50, C.slate300, 0.8);
  doc.text('ARQUITECTURA DE APRENDIZAJE: LAS 3 FÓRMULAS DEL MRU', x + 14, y + h - 20, 'F5', 8.5, C.slate500);

  const cards = [
    {
      eq: 'd = v · t',
      name: 'Distancia',
      prop: 'Proporción Directa',
      note: 'Velocidad fija (v). Gráfica lineal cuya pendiente m = v.',
      col: C.azure,
      bg: C.azureLight,
    },
    {
      eq: 'v = d / t',
      name: 'Velocidad',
      prop: 'Reto de Cálculo',
      note: 'Distancia fija (d) y tiempo meta (t). Calcula v exacta.',
      col: C.amber,
      bg: C.amberLight,
    },
    {
      eq: 't = d / v',
      name: 'Tiempo',
      prop: 'Proporción Inversa',
      note: 'Distancia fija por bloque. Al duplicar v, el tiempo baja a la mitad.',
      col: C.emerald,
      bg: C.emeraldLight,
    },
  ];

  const gap = 10;
  const cw = (w - 28 - gap * 2) / 3;
  const ch = h - 42;
  const cy = y + 12;

  cards.forEach((card, i) => {
    const cx = x + 14 + i * (cw + gap);
    doc.roundRect(cx, cy, cw, ch, 6, C.white, card.col, 0.9);
    doc.roundRect(cx + 8, cy + ch - 30, cw - 16, 22, 4, card.bg, null);
    doc.textCenter(card.eq, cx + cw / 2, cy + ch - 23, 'F5', 12, card.col);
    doc.text(card.name, cx + 10, cy + ch - 46, 'F2', 10.5, C.slate900);
    doc.text(card.prop, cx + 10, cy + ch - 59, 'F5', 7.8, card.col);
    const lines = wrapText(card.note, cw - 20, 8.3, 'F1');
    let ly = cy + ch - 74;
    for (const ln of lines) {
      doc.text(ln, cx + 10, ly, 'F1', 8.3, C.slate700);
      ly -= 11;
    }
  });
}

function drawThreeGraphsFigure(doc) {
  const figH = 158;
  doc.ensureSpace(figH + 18);
  const y0 = doc.y - figH;
  const gap = 12;
  const pw = (CONTENT_W - gap * 2) / 3;

  const panels = [
    {
      title: '1. Directa: d = v · t',
      xAxis: 't (s)',
      yAxis: 'd (m)',
      col: C.azure,
      drawCurve: (gx, gy, gw, gh) => {
        // Straight line from origin + slope triangle
        doc.line(gx, gy, gx + gw * 0.88, gy + gh * 0.88, C.azure, 1.8);
        doc.line(gx + gw * 0.35, gy + gh * 0.35, gx + gw * 0.7, gy + gh * 0.35, C.amber, 1.0, [2, 2]);
        doc.line(gx + gw * 0.7, gy + gh * 0.35, gx + gw * 0.7, gy + gh * 0.7, C.amber, 1.0, [2, 2]);
        doc.circle(gx + gw * 0.35, gy + gh * 0.35, 2.3, C.azure, C.white, 0.8);
        doc.circle(gx + gw * 0.7, gy + gh * 0.7, 2.3, C.azure, C.white, 0.8);
        doc.text('t2 - t1', gx + gw * 0.44, gy + gh * 0.23, 'F5', 7.0, C.amber);
        doc.text('d2 - d1', gx + gw * 0.72, gy + gh * 0.50, 'F5', 7.0, C.amber);
        doc.text('m = v', gx + gw * 0.14, gy + gh * 0.72, 'F2', 8, C.azure);
      },
    },
    {
      title: '2. Inversa: t = d / v',
      xAxis: 'v (m/s)',
      yAxis: 't (s)',
      col: C.emerald,
      drawCurve: (gx, gy, gw, gh) => {
        // Hyperbola points y = k/x
        const pts = [];
        for (let i = 0; i <= 16; i++) {
          const u = 0.14 + (i / 16) * 0.8;
          const vNorm = Math.min(0.95, 0.125 / u);
          pts.push([gx + u * gw, gy + vNorm * gh]);
        }
        for (let i = 0; i < pts.length - 1; i++) {
          doc.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], C.emerald, 1.8);
        }
        [0.2, 0.4, 0.8].forEach((u) => {
          const vn = 0.125 / u;
          doc.circle(gx + u * gw, gy + vn * gh, 2.4, C.emerald, C.white, 0.8);
        });
        doc.text('v · t = cte', gx + gw * 0.42, gy + gh * 0.74, 'F5', 7.5, C.emerald);
      },
    },
    {
      title: '3. Persecución: Alcance',
      xAxis: 't (s)',
      yAxis: 'd (m)',
      col: C.red,
      drawCurve: (gx, gy, gw, gh) => {
        // Player starts at d0 (y = 0.30*gh) with gentler slope -> reaches (0.72, 0.82)
        doc.line(gx, gy + gh * 0.3, gx + gw * 0.9, gy + gh * 0.92, C.azure, 1.5);
        // Police starts at 0 with steeper slope -> crosses at (0.64, 0.74)
        doc.line(gx, gy, gx + gw * 0.82, gy + gh * 0.95, C.red, 1.6);
        doc.circle(gx + gw * 0.64, gy + gh * 0.74, 3.0, C.amber, C.slate900, 0.9);
        doc.text('d0', gx + 3, gy + gh * 0.34, 'F5', 7.2, C.azure);
        doc.text('Policía', gx + gw * 0.25, gy + gh * 0.16, 'F2', 7.2, C.red);
        doc.text('(t*, d*)', gx + gw * 0.56, gy + gh * 0.84, 'F5', 7.2, C.slate900);
      },
    },
  ];

  panels.forEach((p, idx) => {
    const px = MARGIN_L + idx * (pw + gap);
    doc.roundRect(px, y0, pw, figH, 6, C.white, C.slate300, 0.8);
    doc.text(p.title, px + 10, y0 + figH - 16, 'F2', 9.0, p.col);
    const gx = px + 26;
    const gy = y0 + 22;
    const gw = pw - 38;
    const gh = figH - 52;
    // Grid
    for (let g = 1; g <= 3; g++) {
      doc.line(gx, gy + (gh * g) / 4, gx + gw, gy + (gh * g) / 4, C.slate100, 0.5);
      doc.line(gx + (gw * g) / 4, gy, gx + (gw * g) / 4, gy + gh, C.slate100, 0.5);
    }
    // Axes
    doc.line(gx, gy, gx, gy + gh, C.slate700, 1.0);
    doc.line(gx, gy, gx + gw, gy, C.slate700, 1.0);
    doc.text(p.yAxis, px + 6, gy + gh - 6, 'F5', 7.0, C.slate500);
    doc.textRight(p.xAxis, gx + gw, y0 + 10, 'F5', 7.0, C.slate500);
    p.drawCurve(gx, gy, gw, gh);
  });

  doc.y = y0 - 12;
}

function drawHighwayDiagram(doc) {
  const figH = 116;
  doc.ensureSpace(figH + 16);
  const y0 = doc.y - figH;
  doc.roundRect(MARGIN_L, y0, CONTENT_W, figH, 6, C.slate900, C.slate700, 0.8);
  doc.text('ESQUEMA DE LA AUTOPISTA MRU (3 CARRILES Y ELEMENTOS EN PISTA)', MARGIN_L + 12, y0 + figH - 15, 'F5', 8.2, C.azureLight);

  const rx = MARGIN_L + 16;
  const ry = y0 + 18;
  const rw = CONTENT_W - 32;
  const rh = 72;
  doc.rect(rx, ry, rw, rh, [0.12, 0.16, 0.24], C.slate500, 0.6);
  // Lane dividers
  doc.line(rx, ry + rh / 3, rx + rw, ry + rh / 3, C.slate300, 0.7, [6, 5]);
  doc.line(rx, ry + (rh * 2) / 3, rx + rw, ry + (rh * 2) / 3, C.slate300, 0.7, [6, 5]);

  // Police car behind on left
  doc.roundRect(rx + 18, ry + 48, 36, 16, 3, C.white, C.red, 1.0);
  doc.rect(rx + 32, ry + 51, 8, 10, C.azure, null);
  doc.text('Patrulla', rx + 16, ry + 39, 'F5', 7.0, C.redLight);

  // Player kart middle
  doc.roundRect(rx + 110, ry + 28, 36, 16, 3, C.azure, C.white, 1.0);
  doc.text('Jugador', rx + 111, ry + 19, 'F5', 7.0, C.azureLight);

  // Low barrier (jumpable)
  doc.rect(rx + 210, ry + 27, 10, 18, C.amber, C.white, 0.7);
  doc.text('Barrera (Saltar)', rx + 188, ry + 17, 'F1', 7.0, C.amberLight);

  // Blue Ring
  doc.circle(rx + 305, ry + 58, 7, null, C.azure, 2.0);
  doc.text('+150 pts / Enfria', rx + 274, ry + 42, 'F1', 7.0, C.azureLight);

  // High wall / drone
  doc.rect(rx + 382, ry + 5, 12, 18, C.red, C.white, 0.7);
  doc.text('Muro / Dron (-1 vida)', rx + 352, ry + 28, 'F1', 7.0, C.redLight);

  // Green Heart
  doc.circle(rx + 440, ry + 36, 6.5, C.emerald, C.white, 1.0);
  doc.text('+1 Vida', rx + 424, ry + 19, 'F1', 7.0, C.emeraldLight);

  doc.y = y0 - 12;
}

// =========================================================================
// BUILD MANUAL CONTENT
// =========================================================================

const doc = new PdfDoc();

// --- PAGE 1: COVER ---
doc.newPage(true);

doc.roundRect(MARGIN_L, PAGE_H - 252, CONTENT_W, 206, 10, C.navy, null);
doc.text('LABORATORIO EDUCATIVO DE FÍSICA · SECUNDARIA', MARGIN_L + 24, PAGE_H - 80, 'F5', 9.5, [0.49, 0.83, 0.99]);
doc.text('Desk Racer · Cinemática', MARGIN_L + 24, PAGE_H - 118, 'F2', 28, C.white);
doc.text('Manual Profesional de Usuario, Docente y Laboratorio MRU', MARGIN_L + 24, PAGE_H - 144, 'F1', 13, [0.88, 0.93, 0.99]);
doc.line(MARGIN_L + 24, PAGE_H - 162, MARGIN_L + 220, PAGE_H - 162, C.azure, 1.8);
doc.text('Autopista MRU · 3 Modalidades · Gráficas en Tiempo Real · Modo Cañón · PWA y Ahorro de Batería', MARGIN_L + 24, PAGE_H - 184, 'F1', 9.2, [0.76, 0.84, 0.94]);
doc.text('Edición Oficial 2026  ·  Compatible con Escritorio, Tablet y Móvil (iOS / Android)', MARGIN_L + 24, PAGE_H - 210, 'F5', 8.2, [0.65, 0.74, 0.85]);

doc.y = PAGE_H - 274;
drawCoverSchematic(doc, MARGIN_L, doc.y - 164, CONTENT_W, 164);
doc.y -= 182;

doc.subHeading('Índice de Contenidos del Manual', C.slate900);
doc.table(
  ['Sección', 'Tema Principal', 'Qué encontrarás'],
  [
    ['01', 'Propósito y Arranque Rápido', 'Requisitos, flujo del Menú Principal en 3 pestañas y carga inicial.'],
    ['02', 'Modalidades de Juego MRU', 'Modo Solo · 1 Auto, Persecución · Reto y Persecución Libre dinámica.'],
    ['03', 'Fórmulas y Tablas Exactas', 'd = v·t, v = d/t y t = d/v con divisores enteros y proporcionalidad.'],
    ['04', 'Controles y Cámaras 3D', 'Teclado, panel táctil móvil, 4 vistas de cámara, pausa y sonido.'],
    ['05', 'Sistema Arcade y Puntuación', '5 vidas, saltos, círculos azules, combos x5, corazones y calor policial.'],
    ['06', 'Gráficas Interactivas y Cañón', 'Zoom con rueda/pellizco, puntos (x,y), deslizador y Modo Reto en aula.'],
    ['07', 'Ahorro de Batería y PWA', 'Modo Eco (30 FPS, suspensión GPU), instalación en PC/móvil y uso offline.'],
    ['08', 'Guía Rápida para Docentes', 'Secuencia sugerida de 3 actividades prácticas para 2º y 3º de secundaria.'],
  ],
  [44, 155, CONTENT_W - 199]
);

// --- PAGE 2: 01. ARRANQUE & 02. MODALIDADES ---
doc.newPage(false);

doc.sectionHeading(
  '01. INTRODUCCIÓN Y ARRANQUE RÁPIDO',
  'Laboratorio 3D de Movimiento Rectilíneo Uniforme',
  'Qué es Desk Racer · Cinemática y cómo se configura una carrera en menos de 15 segundos.'
);

doc.paragraph(
  'Desk Racer · Cinemática es una aplicación web progresiva (PWA) interactiva en 3D diseñada para la enseñanza y experimentación del Movimiento Rectilíneo Uniforme (MRU) en 2º y 3º de secundaria. Ambientada sobre un escritorio escolar en escala 1:87, combina la conducción en una autopista recta de tres carriles con un motor cinemático exacto (sin aceleración oculta dentro de cada tramo) y gráficas matemáticas verificables segundo a segundo.'
);

doc.subHeading('Flujo del Menú Principal (3 Pestañas)');
doc.bullet(
  'Pestaña 1 · Modalidad',
  'Elige entre Modo Solo · 1 Auto (1 función), Persecución · Reto (2 funciones con pronóstico matemático) o Persecución Libre (conducción arcade en vivo sin configurar fórmulas).'
);
doc.bullet(
  'Pestaña 2 · Fórmula',
  'Disponible en Modo Solo y Persecución · Reto. Selecciona la variable objetivo: Distancia (d = v · t), Velocidad (v = d / t) o Tiempo (t = d / v). En Persecución Libre este paso se omite automáticamente para entrar directo a jugar.'
);
doc.bullet(
  'Pestaña 3 · Datos',
  'Define la velocidad fija, la distancia de bloque o la ventaja inicial (d0) y tu pronóstico matemático. Pulsa EMPEZAR CARRERA o presiona ENTER para iniciar de inmediato.'
);

doc.callout(
  'Nota sobre la carga inicial de modelos 3D',
  'Al abrir la aplicación por primera vez, el botón EMPEZAR CARRERA muestra el porcentaje de descarga de los tres modelos 3D del entorno (escritorio, auto y habitación). Una vez instalados en caché mediante Service Worker, las siguientes aperturas son instantáneas incluso sin conexión a internet.',
  'info'
);

doc.sectionHeading(
  '02. LAS TRES MODALIDADES DE JUEGO',
  'Solo, Persecución · Reto y Persecución Libre',
  'Cada modalidad responde a un objetivo distinto: demostración directa, validación de hipótesis o escape arcade.'
);

doc.table(
  ['Modalidad', 'Autos en pista', 'Control de velocidad', 'Objetivo principal'],
  [
    ['Modo Solo · 1 Auto', '1 (Jugador)', 'Fija por fórmula o bloque (no cambia con flechas)', 'Comprobar d = v·t, calcular v = d/t o comparar bloques en t = d/v.'],
    ['Persecución · Reto', '2 (Jugador + Patrulla)', 'Constante en ambos vehículos durante toda la carrera', 'Predecir metro, segundo o velocidad de alcance antes de correr y validar el veredicto.'],
    ['Persecución Libre', '2 (Jugador + Patrulla)', 'Dinámica en vivo con Arriba/Abajo o botones en pantalla', 'Escapar manejando marchas (10 a 120 m/s), evitando choques y sobrecalentamiento.'],
  ],
  [105, 92, 145, CONTENT_W - 342]
);

doc.subHeading('Veredicto Persistente en Persecución · Reto');
doc.paragraph(
  'Cuando pronosticas en qué metro o segundo te alcanza la patrulla (o seleccionas "Nunca me alcanza"), la carrera no termina por un temporizador arbitrario. Si la patrulla es más rápida (vP > vJ), la secuencia de captura se activa al llegar al punto exacto de intersección (t*, d*). Al finalizar aparece un cartel persistente de ¡GANASTE! o ¡PERDISTE! comparando tu pronóstico frente al resultado real. Este cartel permanece fijo en pantalla hasta que elijas Ver Gráfica y Análisis, Jugar de Nuevo o Menú Principal.'
);

// --- PAGE 3: 03. FÓRMULAS + DIAGRAMA DE GRÁFICAS ---
doc.newPage(false);

doc.sectionHeading(
  '03. FÓRMULAS DEL MRU Y PROPORCIONALIDAD',
  'Matemática exacta dentro de cada tramo',
  'Cómo selecciona la simulación sus números enteros para facilitar el cálculo mental en clase.'
);

doc.paragraph(
  'Dentro de cada tramo uniforme se cumple estrictamente la ecuación MRU de desplazamiento (d2 - d1) = v · (t2 - t1). Todas las opciones preconfiguradas utilizan divisores exactos para que los estudiantes obtengan tiempos, distancias y velocidades enteras sin decimales confusos.'
);

doc.table(
  ['Fórmula', 'Dato fijo (Constante)', 'Variable que cambia', 'Comportamiento en gráfica'],
  [
    ['d = v · t\n(Distancia)', 'Velocidad v elegida por el estudiante (10 a 100 m/s).', 'Tiempo t avanza segundo a segundo.', 'Recta que parte del origen con pendiente constante m = v (Proporción Directa).'],
    ['v = d / t\n(Velocidad)', 'Distancia fija de bloque (200 a 2000 m) + Tiempo meta t.', 'Velocidad v calculada e ingresada antes de correr.', 'Reto de cálculo: si v es mayor que d/t llegas antes; si es menor llegas después.'],
    ['t = d / v\n(Tiempo)', 'Distancia fija idéntica en cada bloque (ej. 400 m).', 'Velocidad v sube en cada bloque usando divisores exactos.', 'Curva hiperbólica decreciente: el producto v · t = d permanece constante.'],
  ],
  [82, 130, 128, CONTENT_W - 340]
);

drawThreeGraphsFigure(doc);

doc.subHeading('Ecuación de Alcance en Persecución (2 Funciones Lineales)');
doc.paragraph(
  'El jugador parte con una ventaja inicial d0 (de 100 m a 1000 m) por delante de la patrulla, que inicia en el metro 0. Sus posiciones respecto al tiempo son dJ(t) = d0 + vJ · t y dP(t) = vP · t. Cuando vP > vJ, el tiempo exacto de captura es t* = d0 / (vP - vJ) y la distancia de intersección medida desde la salida policial es d* = vP · t*. Si vP <= vJ, las rectas son paralelas o divergen y la patrulla nunca alcanza al jugador.'
);

doc.callout(
  'Ejemplo guiado para el pizarrón',
  'Ventaja d0 = 200 m, Jugador vJ = 20 m/s, Patrulla vP = 40 m/s. Velocidad relativa de acercamiento: 40 - 20 = 20 m/s. Tiempo de alcance: t* = 200 / 20 = 10 s. Metro exacto de captura: d* = 40 × 10 = 400 m (equivalente a 200 + 20 × 10 = 400 m).',
  'good'
);

// --- PAGE 4: 04. CONTROLES Y CÁMARAS + 05. SISTEMA ARCADE ---
doc.newPage(false);

doc.sectionHeading(
  '04. CONTROLES, VISTAS DE CÁMARA Y AUDIO',
  'Manejo completo en teclado, ratón y pantalla táctil',
  'Todos los atajos disponibles durante la conducción y el análisis.'
);

doc.table(
  ['Acción', 'Teclado (PC / Mac)', 'Móvil / Tablet (Táctil)', 'Observaciones'],
  [
    ['Cambiar de carril', 'A / D  o  Flecha Izq / Der', 'Botones táctiles IZQ y DER', 'Movimiento lateral ágil entre los 3 carriles.'],
    ['Saltar barreras bajas', 'Barra Espaciadora', 'Botón central SALTAR', 'Salta barreras naranjas sin alterar la velocidad v.'],
    ['Acelerar / Frenar', 'W / S  o  Flecha Arriba / Abajo', 'Tira flotante + Acelerar / -', 'Activo únicamente en Persecución Libre (10 a 120 m/s).'],
    ['Cambiar cámara', 'Teclas 1, 2, 3 o 4', 'Barra superior de cámaras', '1 Persecución, 2 Cabina, 3 Escritorio (órbita), 4 Dron.'],
    ['Pausa / Reanudar', 'P  o  Escape', 'Botón superior Pausa', 'Abre menú rápido: Reanudar, Reiniciar o Menú Principal.'],
    ['Silenciar sonido', 'M', 'Icono de altavoz arriba a la derecha', 'Activa/desactiva motor sintetizado y efectos sin archivos externos.'],
    ['Ver Gráfica completa', 'Clic en Ver Gráfica', 'Botón Ver Gráfica en barra superior', 'Detiene la corrida actual y abre el laboratorio de gráficas.'],
  ],
  [102, 118, 128, CONTENT_W - 348]
);

doc.subHeading('Las 4 Vistas de Cámara 3D');
doc.bullet('1 · Persecución', 'Cámara trasera baja tras el auto. Incluye ensanchamiento dinámico del campo de visión (FOV) al aumentar la velocidad y retrocede ligeramente cuando la patrulla está a menos de 20 m.');
doc.bullet('2 · Cabina', 'Vista en primera persona al ras del asfalto con marco de visera de casco para sentir la rapidez real de cada metro por segundo.');
doc.bullet('3 · Escritorio', 'Órbita libre con ratón o toque sobre todo el diorama del escritorio y la habitación para observar la maqueta completa.');
doc.bullet('4 · Dron', 'Plano elevado lateral que muestra la autopista recta aproximándose, ideal para proyectar al grupo la llegada a metas y tramos.');

// Vector Keyboard & Touch Reference Box on Page 4
const kcH = 92;
doc.ensureSpace(kcH + 10);
const kcY = doc.y - kcH;
doc.roundRect(MARGIN_L, kcY, CONTENT_W, kcH, 6, C.slate50, C.slate300, 0.75);
doc.text('MAPA RÁPIDO DE TECLAS Y GESTOS EN PANTALLA', MARGIN_L + 12, kcY + kcH - 16, 'F5', 8.2, C.azure);
const keyItems = [
  ['A / <-', 'Carril Izquierdo'],
  ['D / ->', 'Carril Derecho'],
  ['ESPACIO', 'Saltar barrera baja'],
  ['W / S / Arriba / Abajo', 'Velocidad (P. Libre)'],
  ['1 · 2 · 3 · 4', 'Vistas de Cámara'],
  ['P / ESC', 'Pausar Carrera'],
  ['M', 'Silenciar Audio'],
  ['Rueda / 2 Dedos', 'Zoom en Gráfica'],
];
const kCols = 4;
const kPad = 12;
const kGap = 8;
const kw = (CONTENT_W - kPad * 2 - kGap * (kCols - 1)) / kCols;
keyItems.forEach(([kCap, kDesc], idx) => {
  const row = Math.floor(idx / kCols);
  const col = idx % kCols;
  const bx = MARGIN_L + kPad + col * (kw + kGap);
  const by = kcY + kcH - 46 - row * 32;
  doc.roundRect(bx, by, kw, 26, 4, C.white, C.slate300, 0.7);
  doc.text(kCap, bx + 6, by + 15, 'F5', 7.6, C.slate900);
  doc.text(kDesc, bx + 6, by + 5, 'F1', 7.4, C.slate500);
});
doc.y = kcY - 8;

// --- PAGE 5: 05. MECÁNICAS ARCADE Y PERSECUCIÓN LIBRE ---
doc.newPage(false);

doc.sectionHeading(
  '05. MECÁNICAS ARCADE Y PERSECUCIÓN LIBRE',
  'Obstáculos, recompensas, vidas y presión policial',
  'Cómo funciona la supervivencia sin romper las reglas matemáticas del MRU.'
);

drawHighwayDiagram(doc);

doc.bullet('5 Vidas iniciales', 'Cada choque contra una barrera baja (sin saltar), muro alto o dron oscilante resta 1 vida. En Solo y Persecución · Reto, chocar NO cambia tu velocidad para respetar el MRU.');
doc.bullet('Saltos y Círculos Azules', 'Saltar una barrera baja o recoger un círculo azul otorga +150 × combo puntos. Recoger 4 círculos seguidos sin chocar sube tu multiplicador hasta x5.');
doc.bullet('Corazones Verdes', 'Aparecen cada 5 tramos (~1,000 m). Recuperan +1 vida si tienes menos de 5, o suman +300 × combo puntos si ya tienes vida completa.');

doc.subHeading('Reglas especiales de Persecución Libre');
doc.paragraph(
  'Para que la patrulla represente un desafío real incluso si el jugador acelera al máximo, Persecución Libre incorpora cuatro mecánicas tácticas que se registran fielmente como nuevos tramos en las gráficas:'
);
doc.bullet('Desaceleración por choque', 'Impactar un obstáculo baja tu velocidad 2 marchas (mínimo 15 m/s) y bloquea acelerar durante 1.3 segundos, abriendo una brecha real para que la patrulla se acerque.');
doc.bullet('Niveles de Alerta Policial (1 a 5)', 'Con el tiempo (10 s, 20 s, 32 s, 46 s) o la distancia recorrida (450 m, 1100 m, 2000 m, 3200 m), la patrulla escala su velocidad base de 40 m/s hasta 55, 70, 90 y 105 m/s.');
doc.bullet('Turbo Policial Periódico', 'Cada pocos segundos la patrulla activa un impulso turbo de 5.5 segundos (hasta 135 m/s) para presionar y forzar al jugador a esquivar con precisión.');
doc.bullet('Sobrecalentamiento y Enfriamiento', 'Mantener velocidades >= 100 m/s durante 7.5 s continuos recalienta el motor y te baja a 80 m/s. Recoger círculos azules enfría el motor (-3.5 s del medidor) para premiar el manejo hábil.');

// --- PAGE 6: 06. GRÁFICAS ---
doc.newPage(false);

doc.sectionHeading(
  '06. GRÁFICAS INTERACTIVAS Y MODO PROYECTAR (CAÑÓN)',
  'Herramientas de lectura matemática en vivo y post-carrera',
  'Diseñadas para analizar coordenadas exactas desde computadora, celular o proyector escolar.'
);

doc.subHeading('Panel de Gráfica en Vivo (Durante la Carrera)');
doc.bullet('Selector de variables (d · v · t)', 'Marca 1, 2 o las 3 variables simultáneamente o usa los botones rápidos (Las 3, d + v, d, v, t).');
doc.bullet('Pestañas Directa e Inversa', 'Alterna entre Directa: d = v·t (recta acumulada, comparando jugador y patrulla) e Inversa: t = d/v (hipérbola con intentos previos).');
doc.bullet('Pantalla Completa', 'Pulsa el botón Pantalla Completa del panel para expandir la gráfica en tiempo real.');

doc.subHeading('Laboratorio Post-Carrera y Modo Proyectar · Cañón');
doc.paragraph(
  'Al terminar o pulsar Ver Gráfica se abre un diálogo con 3 pestañas limpias (Gráfica, Tabla de datos y ¿Qué aprendiste?) más el botón Pantalla Completa para proyección:'
);
doc.bullet('Zoom directo con Mouse y Dedos', 'Usa la rueda del ratón o pellizca con dos dedos en celular para acercar hasta 10x. Arrastra para moverte y haz doble clic para restablecer 1:1. También cuentas con botones [Zoom +], [Zoom -] y 1:1.');
doc.bullet('Marcador de Coordenadas (x, y)', 'Haz clic o toca cualquier punto de la gráfica para colocar un pin con sus coordenadas exactas y leer valores sin esfuerzo. Usa Borrar para limpiar los pines.');
doc.bullet('Deslizador segundo a segundo', 'Arrastra el deslizador inferior para inspeccionar el triángulo de pendiente ((d2 - d1) entre (t2 - t1) = v) o la lectura exacta de tiempo, distancia y velocidad.');
doc.bullet('Fondo Blanco / Oscuro y Modo Reto', 'Alterna a Fondo Blanco para proyectar con cañón en aula iluminada y activa Modo Reto (Ocultar v) para esconder las respuestas numéricas y pedir al grupo que las calcule leyendo los ejes.');

// --- PAGE 6: 07. AHORRO DE BATERÍA + PWA + 08. GUÍA DOCENTE ---
doc.newPage(false);

doc.sectionHeading(
  '07. AHORRO DE BATERÍA Y APLICACIÓN PWA',
  'Rendimiento optimizado para laptops y teléfonos en clase',
  'Por qué la app consume mínima energía sin perder nitidez ni respuesta.'
);

doc.table(
  ['Modo / Tecnología', 'Estado por defecto', 'Comportamiento técnico'],
  [
    ['Modo Ahorro de Batería (🔋 Ahorro)', 'Activado (ON)', 'Limita el render 3D a 30 FPS, resolución nativa 1x, desactiva sombras dinámicas y posproceso pesado (render de una sola pasada).'],
    ['Modo Calidad Máxima (Ahorro: OFF)', 'Opcional (1 clic)', 'Activa 60 FPS, DPR hasta 1.5x, sombras suaves y efectos de profundidad/bloom para equipos conectados a corriente.'],
    ['Suspensión en Reposo (Zero-Idle)', 'Siempre activo', 'Detiene automáticamente la GPU (0 FPS) cuando está abierto el Menú Principal, Pausa, Veredicto, Gráfica, Manual, pestaña oculta o auto detenido.'],
    ['Instalación PWA y Offline', 'Workbox CacheFirst', 'En Windows, Mac o Android aparece el botón Instalar app; en iPhone/iPad Safari muestra guía Compartir -> Agregar a inicio. Caché de modelos 3D, fuentes y manuales.'],
  ],
  [140, 90, CONTENT_W - 230]
);

doc.sectionHeading(
  '08. GUÍA RÁPIDA PARA EL DOCENTE EN AULA',
  'Tres secuencias didácticas listas para clase de Física',
  'Sugerencias prácticas de 10 a 15 minutos usando proyector o dispositivos de alumnos.'
);

doc.callout(
  'Actividad 1 · Proporcionalidad Directa y Pendiente (d = v · t)',
  '1) En Modo Solo + d = v·t, elige v = 20 m/s. Pregunta al grupo en qué segundo pasarán por los 100 m y 200 m. 2) Al llegar a 200 m abre Ver Gráfica -> Pantalla Completa en Fondo Blanco. 3) Activa Modo Reto, coloca dos puntos con clic sobre la recta y pide calcular la pendiente (d2 - d1) / (t2 - t1).',
  'info'
);

doc.callout(
  'Actividad 2 · Proporcionalidad Inversa (t = d / v)',
  '1) Elige Modo Solo + t = d / v con bloque fijo de 400 m. 2) Recorre los tramos a 10, 20, 40 y 80 m/s observando cómo al duplicar v el tiempo cae a la mitad (40 s -> 20 s -> 10 s -> 5 s). 3) Abre la gráfica hiperbólica y verifica en la tabla que el producto v × t siempre vale 400.',
  'good'
);

doc.callout(
  'Actividad 3 · Encuentro de Dos Móviles (Persecución · Reto)',
  '1) Configura Jugador vJ = 20 m/s, Ventaja d0 = 300 m y Patrulla vP = 50 m/s. 2) Antes de iniciar, cada equipo calcula t* = 300 / (50 - 20) = 10 s y d* = 500 m, e ingresa su pronóstico. 3) Corran la persecución, revisen el cartel de veredicto y hagan zoom en el punto exacto donde se cruzan ambas rectas.',
  'warn'
);

const outDir = path.resolve('public');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'Manual_Desk_Racer_MRU.pdf');
const pdfBytes = doc.buildPdfBuffer();
fs.writeFileSync(outPath, pdfBytes);
console.log(`Generated ${outPath} (${pdfBytes.length} bytes, ${doc.pages.length} pages)`);
