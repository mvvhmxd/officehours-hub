/**
 * Read a picked image into a data URL small enough to sit in `localStorage` beside
 * everything else (the whole origin gets ~5 MB, and one unscaled phone photo is 4 of them).
 *
 * Square-crops from the centre and re-encodes to JPEG at `size`px. Returns a message
 * instead of throwing, because every caller shows it next to the file input.
 */
export type ReadImageResult = { ok: true; dataUrl: string } | { ok: false; error: string };

const MAX_BYTES = 8 * 1024 * 1024;

export async function readSquareImage(file: File, size = 320): Promise<ReadImageResult> {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'That file is not an image. Pick a JPG, PNG, WebP or GIF.' };
  }
  if (file.size > MAX_BYTES) {
    return { ok: false, error: 'That image is over 8 MB. Pick a smaller one, or take a new photo at a lower resolution.' };
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode'));
      el.src = url;
    });

    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) return { ok: false, error: 'That image could not be read. Try a different file.' };

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, error: 'This browser could not process the image.' };
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return { ok: true, dataUrl: canvas.toDataURL('image/jpeg', 0.82) };
  } catch {
    return { ok: false, error: 'That image could not be read. Try a different file.' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Wider crop for a project picture: 16:9, so the notice board reads as a board. */
export async function readWideImage(file: File, width = 640): Promise<ReadImageResult> {
  if (!file.type.startsWith('image/')) return { ok: false, error: 'That file is not an image. Pick a JPG, PNG, WebP or GIF.' };
  if (file.size > MAX_BYTES) return { ok: false, error: 'That image is over 8 MB. Pick a smaller one.' };
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode'));
      el.src = url;
    });
    const height = Math.round((width * 9) / 16);
    const srcH = Math.min(img.naturalHeight, (img.naturalWidth * 9) / 16);
    const srcW = Math.min(img.naturalWidth, (srcH * 16) / 9);
    if (!srcW || !srcH) return { ok: false, error: 'That image could not be read. Try a different file.' };
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, error: 'This browser could not process the image.' };
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - srcW) / 2, (img.naturalHeight - srcH) / 2, srcW, srcH, 0, 0, width, height);
    return { ok: true, dataUrl: canvas.toDataURL('image/jpeg', 0.8) };
  } catch {
    return { ok: false, error: 'That image could not be read. Try a different file.' };
  } finally {
    URL.revokeObjectURL(url);
  }
}
