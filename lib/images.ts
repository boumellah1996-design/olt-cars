export const FALLBACK_VEHICLE_IMAGE =
  "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1600&q=80";

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image load failed"));
    image.src = src;
  });
}

function drawJpeg(image: HTMLImageElement, maxSize: number, quality: number) {
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export async function compressImageFile(file: File) {
  const dataUrl = await readFile(file);
  try {
    const image = await loadImage(dataUrl);
    let maxSize = 720;
    let quality = 0.62;
    let result = dataUrl;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const next = drawJpeg(image, maxSize, quality);
      if (!next) break;
      result = next;
      if (result.length <= 90000) return result;
      maxSize = Math.round(maxSize * 0.75);
      quality = Math.max(0.35, quality - 0.1);
    }
    return result;
  } catch {
    return dataUrl;
  }
}
