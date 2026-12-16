/**
 * The page after a print that lists its settings (PrintSettings.settingsPage): what paper, who is in the middle,
 * how the families are arranged, where the title and the families' names stand (centimetres from the paper's
 * edges), so the same print can be made again. A4 portrait, drawn in the poster's own colours and lettering.
 */
import { escapeText } from '../xml/xml-writer';
import { palette } from './heritage';
import type { QrPath } from './qr';

export interface SettingsSheet {
  title: string;
  subtitle: string;
  sections: { heading: string; rows: [label: string, value: string][] }[];
  footer: string;
  /**
   * The print's address in Stemma as a QR code (see qrPath), drawn at the foot of the page with `qrNote` beside it, so
   * scanning it opens the print with these settings again. Left out, the page has no code.
   */
  qr?: QrPath;
  qrNote?: string;
}

/** A4 portrait in CSS pixels (96 per inch). */
export const SETTINGS_PAGE = { w: 794, h: 1123, widthMm: 210, heightMm: 297 };

const HEAD = "'Alegreya Variable', Georgia, serif";
const SANS = "'Alegreya Sans', 'Segoe UI', sans-serif";

/** Every character the page uses, for embedding the fonts. */
export function settingsText(sheet: SettingsSheet): string {
  return [sheet.title, sheet.subtitle, sheet.footer, sheet.qrNote ?? '', ...sheet.sections.flatMap((s) => [s.heading, ...s.rows.flat()])].join(' ');
}

/** A QR code's modules are at least this big (about 0.42 mm), so a phone can still read a big one printed. */
const QR_MODULE = 1.6;
/** A small QR code is still drawn this big. */
const QR_MIN_SIDE = 118;
/** Rows are made tighter, down to this, to leave room for a big QR code. */
const MIN_ROW = 15;

/** Where each section starts, by column, and where each column ends, with rows `row` apart. */
function placeSections(sheet: SettingsSheet, row: number, headH: number): { at: { col: number; y: number }[]; bottoms: number[]; heights: number[] } {
  const { h } = SETTINGS_PAGE;
  // Sections down the left column and then the right, a section never split across them.
  const heights = sheet.sections.map((s) => headH + s.rows.length * row + 12);
  const total = heights.reduce((a, b) => a + b, 0);
  const room = h - 190 - 70;
  const limit = Math.max(room, total / 2 + 40);
  let col = 0;
  let y = 190;
  const bottoms = [190, 190];
  const at = heights.map((height, i) => {
    if (col === 0 && y - 190 + height > limit && i > 0) {
      col = 1;
      y = 190;
    }
    const place = { col, y };
    y += height;
    bottoms[col] = y;
    return place;
  });
  return { at, bottoms, heights };
}

export function settingsPageSvg(sheet: SettingsSheet): string {
  const { w, h } = SETTINGS_PAGE;
  const m = 56;
  const colGap = 34;
  const colW = (w - m * 2 - colGap) / 2;
  const headH = 48;
  const foot = h - 70;
  // The QR code wants room at the foot of a column: the rows close up until it has it.
  const lines = (sheet.qrNote ?? '').split('\n').filter(Boolean);
  const want = sheet.qr ? Math.max(QR_MIN_SIDE, (sheet.qr.size + 2) * QR_MODULE) : 0;
  const noteAbove = want > colW - 180;
  const need = want + (noteAbove ? lines.length * 17 + 10 : 0);
  let row = 21;
  let plan = placeSections(sheet, row, headH);
  while (sheet.qr && row > MIN_ROW && foot - Math.min(...plan.bottoms) - 12 < need) plan = placeSections(sheet, --row, headH);
  const text = (x: number, y: number, s: string, size: number, fill: string, extra = '') =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" fill="${fill}" ${extra}>${escapeText(s)}</text>`;
  let out =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<rect width="${w}" height="${h}" fill="${palette.paper}"/>` +
    `<rect x="22" y="22" width="${w - 44}" height="${h - 44}" fill="none" stroke="${palette.accent}" stroke-width="1.6"/>` +
    `<rect x="28" y="28" width="${w - 56}" height="${h - 56}" fill="none" stroke="${palette.accent}" stroke-width="0.6"/>` +
    text(w / 2, 100, sheet.title, 34, palette.accent, `text-anchor="middle" font-family="${HEAD}" font-weight="600"`) +
    text(w / 2, 128, sheet.subtitle, 15, palette.muted, `text-anchor="middle" font-family="${SANS}" font-style="italic"`) +
    `<path d="M${m},146H${w / 2 - 12}M${w / 2 + 12},146H${w - m}" stroke="${palette.accent}" stroke-width="0.8"/>` +
    `<path d="M${w / 2},140L${w / 2 + 6},146L${w / 2},152L${w / 2 - 6},146Z" fill="${palette.accent}"/>`;
  sheet.sections.forEach((s, i) => {
    const { col, y } = plan.at[i];
    const x = m + col * (colW + colGap);
    out += text(x, y + 20, s.heading.toUpperCase(), 13.5, palette.accent, `font-family="${SANS}" font-weight="700" letter-spacing="1.4"`);
    out += `<path d="M${x},${y + 28}H${x + colW}" stroke="${palette.cardEdge}" stroke-width="0.6"/>`;
    s.rows.forEach(([label, value], r) => {
      const ry = y + headH + r * row - 2;
      out += text(x, ry, label, 13.5, palette.muted, `font-family="${SANS}"`);
      out += text(x + colW, ry, value, 13.5, palette.ink, `text-anchor="end" font-family="${SANS}" font-weight="600"`);
    });
  });
  if (sheet.qr) out += qrCode(sheet.qr, lines, plan.bottoms, { m, colW, want, noteAbove });
  out += text(w / 2, h - 52, sheet.footer, 12, palette.faint, `text-anchor="middle" font-family="${SANS}" font-style="italic"`);
  return out + '</svg>';
}

/**
 * The QR code of the print at the foot of the column that ends higher, `want` big where there is room (smaller where
 * not), with its note beside it towards the middle of the page, or above it when the code is too wide for that.
 */
function qrCode(qr: QrPath, lines: string[], bottoms: number[], at: { m: number; colW: number; want: number; noteAbove: boolean }): string {
  const { w, h } = SETTINGS_PAGE;
  const { m, colW, want, noteAbove } = at;
  const col = bottoms[1] < bottoms[0] ? 1 : 0;
  const foot = h - 70;
  const noteH = noteAbove ? lines.length * 17 + 10 : 0;
  const side = Math.min(colW, Math.max(80, Math.min(want, foot - bottoms[col] - 12 - noteH)));
  const top = foot - side;
  const left = col === 0 ? m : w - m - side;
  // A module of quiet zone inside the square; the rest of the page round it is bare paper, light enough for any reader.
  const unit = side / (qr.size + 2);
  let out =
    `<g transform="translate(${(left + unit).toFixed(2)} ${(top + unit).toFixed(2)}) scale(${unit.toFixed(4)})">` +
    `<path d="${qr.d}" fill="${palette.ink}" shape-rendering="crispEdges"/></g>`;
  const first = noteAbove ? top - noteH + 12 : top + side / 2 + 4 - ((lines.length - 1) * 17) / 2;
  const x = noteAbove ? (col === 0 ? left : left + side) : col === 0 ? left + side + 14 : left - 14;
  const anchor = col === 0 ? 'start' : 'end';
  lines.forEach((line, i) => {
    out +=
      `<text x="${x.toFixed(1)}" y="${(first + i * 17).toFixed(1)}" font-size="12.5" fill="${palette.muted}" text-anchor="${anchor}" ` +
      `font-family="${SANS}" font-style="italic">${escapeText(line)}</text>`;
  });
  return out;
}
