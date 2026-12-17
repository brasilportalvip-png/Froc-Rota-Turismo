/**
 * Reduz uma foto no próprio aparelho antes de enviar (máx. 1600 px, JPEG).
 * Abre a foto já reduzida quando o navegador permite (createImageBitmap): gasta pouca memória no celular.
 */
const LADO_MAX = 1600;
const LIMITE_BASE64 = 650_000;

async function abrir(file: File): Promise<{ fonte: CanvasImageSource; w: number; h: number; liberar: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { resizeWidth: LADO_MAX, resizeQuality: 'high', imageOrientation: 'from-image' } as ImageBitmapOptions);
      if (bmp.width > 0 && bmp.height > 0) return { fonte: bmp, w: bmp.width, h: bmp.height, liberar: () => bmp.close() };
    } catch {
      /* navegador antigo: caminho abaixo */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível abrir a foto. Use JPG ou PNG.'));
      el.src = url;
    });
    return { fonte: img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height, liberar: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

export async function fotoReduzida(file: File): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) throw new Error('Escolha um arquivo de foto (JPG ou PNG).');
  const { fonte, w, h, liberar } = await abrir(file);
  try {
    const escala = Math.min(1, LADO_MAX / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * escala));
    canvas.height = Math.max(1, Math.round(h * escala));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Navegador sem suporte a fotos.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
    for (const q of [0.82, 0.72, 0.62, 0.5, 0.4]) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (data.length < LIMITE_BASE64) return data;
    }
    throw new Error('Foto muito pesada. Tente outra.');
  } finally {
    liberar();
  }
}
