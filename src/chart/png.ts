/** Twice the size, so that it stays sharp on a good screen or on paper. */
const SCALE = 2;

/** Turns a picture from writeSvg() into a PNG, which only a browser can do. */
export async function toPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth * SCALE;
    canvas.height = image.naturalHeight * SCALE;
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The browser couldn't make a PNG"))), "image/png");
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
