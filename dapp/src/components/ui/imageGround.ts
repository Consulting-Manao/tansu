/**
 * What an image stands on: white, as logos are drawn for, or dark when it is
 * light artwork on a transparent ground. Unknown when its host does not let
 * the page read its pixels.
 */
export type Ground = "white" | "dark" | "unknown";

const SAMPLE = 32;
const grounds = new Map<string, Promise<Ground>>();

/** Reads a copy of the image: the one shown never waits, nor needs CORS. */
async function readGround(src: string): Promise<Ground> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = src;
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SAMPLE;
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0, SAMPLE, SAMPLE);
  const { data } = context.getImageData(0, 0, SAMPLE, SAMPLE);

  let transparent = 0;
  let ink = 0;
  let light = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = data.subarray(i, i + 4) as unknown as number[];
    if (a! < 245) transparent += 1;
    ink += a!;
    light += (a! * (0.2126 * r! + 0.7152 * g! + 0.0722 * b!)) / 255;
  }
  const isTransparent = transparent / (SAMPLE * SAMPLE) > 0.02;
  return isTransparent && light / ink > 0.8 ? "dark" : "white";
}

export function imageGround(src: string): Promise<Ground> {
  let ground = grounds.get(src);
  if (!ground) {
    ground = readGround(src).catch(() => "unknown" as const);
    grounds.set(src, ground);
  }
  return ground;
}
