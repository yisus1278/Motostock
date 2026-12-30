export async function compressImageFile(
  file: File,
  maxSize = 640,
  quality = 0.78,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
  }

  const image = await loadImage(file);
  const { width, height } = fitDimensions(image.width, image.height, maxSize);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo procesar la imagen en este dispositivo.');
  }

  // Paint white backdrop for transparent PNGs converted to JPEG fallback
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);

  if (image instanceof ImageBitmap) {
    image.close();
  }

  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', Math.min(0.82, quality + 0.02));
}

function fitDimensions(
  srcW: number,
  srcH: number,
  maxSize: number,
): { width: number; height: number } {
  if (srcW <= maxSize && srcH <= maxSize) {
    return { width: Math.max(1, srcW), height: Math.max(1, srcH) };
  }
  const scale = maxSize / Math.max(srcW, srcH);
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

type LoadedImageSource = ImageBitmap | HTMLImageElement;

async function loadImage(file: File): Promise<LoadedImageSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // Fallback below for browsers/formats where createImageBitmap fails
    }
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No se pudo leer la imagen.'));
    };
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });

  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo decodificar la imagen.'));
    img.src = dataUrl;
  });
}
