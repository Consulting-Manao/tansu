export type ImageTone = "default" | "dark" | "light" | "fallback";

const SAMPLE_MAX = 32;
const VISIBLE_ALPHA = 24;
const OPAQUE_ALPHA = 245;
const TRANSPARENT_RATIO = 0.02;
const LIGHT_ARTWORK_LUMINANCE = 0.62;
const DARK_ARTWORK_LUMINANCE = 0.15;
const MAX_CACHE_ENTRIES = 200;
const MAX_CACHED_KEY_LEN = 1024;

const toneCache = new Map<string, ImageTone>();
const pendingProbes = new Map<string, Promise<ImageTone>>();

function linearizeChannel(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.1 relative luminance for 8-bit sRGB channels, in [0, 1]. */
export function relativeLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

/** Downscale into a 32 px box without aspect padding; invalid/0×0 SVGs use 32×32. */
export function sampleSize(
  naturalWidth: number,
  naturalHeight: number,
): { width: number; height: number } {
  if (
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return { width: SAMPLE_MAX, height: SAMPLE_MAX };
  }
  const scale = Math.min(1, SAMPLE_MAX / Math.max(naturalWidth, naturalHeight));
  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale)),
  };
}

/** Pick a backing tile tone from RGBA pixels, ignoring opaque images and anti-aliased fringe. */
export function classifyImagePixels(
  data: Uint8ClampedArray,
): Exclude<ImageTone, "fallback"> {
  const totalPixels = Math.floor(data.length / 4);
  if (totalPixels === 0) return "default";

  let transparentPixels = 0;
  let weightedLuminance = 0;
  let totalWeight = 0;

  for (let i = 0; i < totalPixels * 4; i += 4) {
    const alpha = data[i + 3] ?? 0;
    if (alpha < OPAQUE_ALPHA) transparentPixels += 1;
    if (alpha < VISIBLE_ALPHA) continue;
    const weight = alpha / 255;
    weightedLuminance +=
      relativeLuminance(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0) *
      weight;
    totalWeight += weight;
  }

  if (transparentPixels / totalPixels < TRANSPARENT_RATIO) return "default";
  if (totalWeight === 0) return "default";

  const meanLuminance = weightedLuminance / totalWeight;
  if (meanLuminance >= LIGHT_ARTWORK_LUMINANCE) return "dark";
  if (meanLuminance <= DARK_ARTWORK_LUMINANCE) return "light";
  return "default";
}

function isCacheableUrl(src: string): boolean {
  return !src.startsWith("blob:") && src.length <= MAX_CACHED_KEY_LEN;
}

function cacheTone(src: string, tone: ImageTone): void {
  if (!isCacheableUrl(src)) return;
  if (toneCache.has(src)) toneCache.delete(src);
  if (toneCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = toneCache.keys().next().value;
    if (oldest !== undefined) toneCache.delete(oldest);
  }
  toneCache.set(src, tone);
}

/** LRU cached tone lookup; ephemeral blob URLs and oversized data URIs are skipped. */
export function cachedImageTone(src: string): ImageTone | undefined {
  if (!isCacheableUrl(src)) return undefined;
  const hit = toneCache.get(src);
  if (hit !== undefined) {
    toneCache.delete(src);
    toneCache.set(src, hit);
  }
  return hit;
}

/** Clear settled and in-flight probe entries (intended for tests). */
export function clearImageToneCache(): void {
  toneCache.clear();
  pendingProbes.clear();
}

/**
 * Inspect an image offscreen with CORS enabled so the visible <img> never
 * blocks or taints. Returns "fallback" on CORS taint (cached) or load error
 * (uncached so transient gateway failures can recover).
 */
export function probeImageTone(src: string): Promise<ImageTone> {
  if (!src || typeof document === "undefined" || typeof Image === "undefined") {
    return Promise.resolve("default");
  }
  const hit = cachedImageTone(src);
  if (hit !== undefined) return Promise.resolve(hit);

  const inFlight = pendingProbes.get(src);
  if (inFlight) return inFlight;

  let settled = false;
  const task = new Promise<ImageTone>((resolve) => {
    const probe = new Image();
    const finish = (tone: ImageTone, persist: boolean) => {
      if (settled) return;
      settled = true;
      if (persist) cacheTone(src, tone);
      pendingProbes.delete(src);
      resolve(tone);
    };

    probe.crossOrigin = "anonymous";
    probe.onload = () => {
      try {
        const size = sampleSize(probe.naturalWidth, probe.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = size.width;
        canvas.height = size.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return finish("default", true);
        ctx.drawImage(probe, 0, 0, size.width, size.height);
        const pixels = ctx.getImageData(0, 0, size.width, size.height).data;
        finish(classifyImagePixels(pixels), true);
      } catch {
        finish("fallback", true);
      }
    };
    probe.onerror = () => finish("fallback", false);
    probe.src = src;
  });

  if (!settled && isCacheableUrl(src)) pendingProbes.set(src, task);
  return task;
}
