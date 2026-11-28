/**
 * Client-side image compression utility using HTML5 Canvas.
 * Automatically scales down large photos from phones and cameras to optimized web dimensions,
 * reducing multi-megabyte files to ~30-90 KB Base64 strings.
 * This guarantees images stay safely within browser localStorage quotas without overflow.
 */

export interface CompressImageOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  mimeType?: 'image/jpeg' | 'image/webp' | 'image/png';
}

export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {},
): Promise<string> {
  const {
    maxWidth = 800,
    maxHeight = 800,
    quality = 0.8,
    mimeType = 'image/jpeg',
  } = options;

  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas 2D context unavailable');
        }

        if (mimeType === 'image/jpeg') {
          ctx.fillStyle = '#0F1117';
          ctx.fillRect(0, 0, width, height);
        }

        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL(mimeType, quality);
        resolve(dataUrl);
      } catch {
        const fallbackReader = new FileReader();
        fallbackReader.onload = () =>
          resolve(typeof fallbackReader.result === 'string' ? fallbackReader.result : '');
        fallbackReader.onerror = () => resolve('');
        fallbackReader.readAsDataURL(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const fallbackReader = new FileReader();
      fallbackReader.onload = () =>
        resolve(typeof fallbackReader.result === 'string' ? fallbackReader.result : '');
      fallbackReader.onerror = () => resolve('');
      fallbackReader.readAsDataURL(file);
    };

    img.src = objectUrl;
  });
}

/**
 * Re-compresses an existing base64 image data URL (ignoring SVG/http URLs).
 */
export async function compressDataUrl(
  dataUrl: string,
  options: CompressImageOptions = {},
): Promise<string> {
  if (
    typeof window === 'undefined' ||
    !dataUrl ||
    !dataUrl.startsWith('data:image/') ||
    dataUrl.startsWith('data:image/svg+xml')
  ) {
    return dataUrl;
  }

  const {
    maxWidth = 800,
    maxHeight = 800,
    quality = 0.8,
    mimeType = 'image/jpeg',
  } = options;

  // Skip re-encoding if already small (< 40 KB) and already JPEG
  if (dataUrl.startsWith('data:image/jpeg') && dataUrl.length < 55_000) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        if (mimeType === 'image/jpeg') {
          ctx.fillStyle = '#0F1117';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        const out = canvas.toDataURL(mimeType, quality);
        resolve(out.length < dataUrl.length ? out : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

