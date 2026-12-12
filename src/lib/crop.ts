// Square crop for payment QRs: the order form shows the QR as a square, so a whole screenshot
// would be squashed. Box is in the image's own pixels.

export interface Box {
  x: number
  y: number
  size: number
}

const MIN = 40

/** keeps the square inside a w × h image, no smaller than 40 px (or the image) */
export function clampBox(b: Box, w: number, h: number): Box {
  const size = Math.round(Math.min(Math.max(b.size, Math.min(MIN, w, h)), w, h))
  return {
    x: Math.round(Math.min(Math.max(b.x, 0), w - size)),
    y: Math.round(Math.min(Math.max(b.y, 0), h - size)),
    size,
  }
}

/** starting box: centred, 80% of the short side; a (near-)square image is usually a QR already cut
 *  to the code, so it starts whole (cutting 10% off each edge would cut into the code) */
export const startBox = (w: number, h: number): Box => {
  const size = Math.round(Math.min(w, h) * (Math.max(w, h) <= Math.min(w, h) * 1.1 ? 1 : 0.8))
  return clampBox({ x: (w - size) / 2, y: (h - size) / 2, size }, w, h)
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that image'))), type, quality),
  )
}

/** cuts the box out of the image, at most 800 px a side; PNG keeps the QR sharp, JPEG if PNG is too big */
export async function cropImage(file: Blob, b: Box): Promise<File> {
  const bmp = await createImageBitmap(file)
  const side = Math.min(b.size, 800)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, side, side)
  ctx.drawImage(bmp, b.x, b.y, b.size, b.size, 0, 0, side, side)
  bmp.close?.()
  let blob = await toBlob(canvas, 'image/png')
  if (blob.size > 900 * 1024) blob = await toBlob(canvas, 'image/jpeg', 0.92)
  return new File([blob], blob.type === 'image/png' ? 'qr.png' : 'qr.jpg', { type: blob.type })
}
