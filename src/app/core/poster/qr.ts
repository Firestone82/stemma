import qrcode from 'qrcode-generator';

/** A QR code as one SVG path: `size` modules a side, the dark ones drawn by `d` (one unit a module, no quiet zone). */
export interface QrPath {
  size: number;
  d: string;
}

/**
 * The QR code for `text` (medium error correction, the smallest version it fits), as a path of the dark modules,
 * each row's runs drawn as one rectangle. The text is written byte by byte, so it must be ASCII (an address is).
 */
export function qrPath(text: string): QrPath {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const size = qr.getModuleCount();
  let d = '';
  for (let row = 0; row < size; row++) {
    let col = 0;
    while (col < size) {
      if (!qr.isDark(row, col)) {
        col++;
        continue;
      }
      const from = col;
      while (col < size && qr.isDark(row, col)) col++;
      d += `M${from},${row}h${col - from}v1h${from - col}z`;
    }
  }
  return { size, d };
}
