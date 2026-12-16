/** Pictures are read at most this many pixels on their longer side: a phone's photo is far bigger, and slow to search. */
const MAX_SIDE = 1600;

/**
 * The text of the QR code in a picture's pixels, or null when there is none. The reader (jsQR) is fetched the first
 * time it is needed, so it stays out of the app's first download.
 */
export async function readQrPixels(pixels: ImageData): Promise<string | null> {
  const { default: jsQR } = await import('jsqr');
  const found = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' });
  return found?.data || null;
}

/** The pixels of a picture (or of a video's frame), made smaller where it is bigger than the reader needs. */
export function pixelsOf(source: CanvasImageSource, width: number, height: number, canvas = document.createElement('canvas')): ImageData | null {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** The text of the QR code in a picture file (a photo or a screenshot of the page of settings), or null. */
export async function readQrImage(file: Blob): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const pixels = pixelsOf(bitmap, bitmap.width, bitmap.height);
    return pixels ? readQrPixels(pixels) : null;
  } finally {
    bitmap.close();
  }
}
