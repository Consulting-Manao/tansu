import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cachedImageTone,
  classifyImagePixels,
  clearImageToneCache,
  probeImageTone,
  relativeLuminance,
  sampleSize,
} from "../../../src/components/ui/imageTone";

function rgbaBuffer(
  pixels: Array<[number, number, number, number]>,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach(([r, g, b, a], idx) => {
    out[idx * 4] = r;
    out[idx * 4 + 1] = g;
    out[idx * 4 + 2] = b;
    out[idx * 4 + 3] = a;
  });
  return out;
}

function repeated(
  color: [number, number, number, number],
  count: number,
): Array<[number, number, number, number]> {
  return Array.from({ length: count }, () => color);
}

afterEach(() => {
  clearImageToneCache();
  vi.unstubAllGlobals();
});

describe("relativeLuminance", () => {
  it("computes WCAG relative luminance for light and dark references", () => {
    expect(relativeLuminance(0, 0, 0)).toBeCloseTo(0, 5);
    expect(relativeLuminance(255, 255, 255)).toBeCloseTo(1, 5);
    // SCFLogo.svg fill (#f0f0ee) sits well above the light threshold.
    expect(relativeLuminance(0xf0, 0xf0, 0xee)).toBeGreaterThan(0.8);
    // --color-paper-dark (#1e1630) stays very dark.
    expect(relativeLuminance(0x1e, 0x16, 0x30)).toBeLessThan(0.02);
  });
});

describe("sampleSize", () => {
  it("preserves aspect ratio within 32px and falls back to 32x32 for 0x0 or NaN", () => {
    expect(sampleSize(200, 100)).toEqual({ width: 32, height: 16 });
    expect(sampleSize(100, 400)).toEqual({ width: 8, height: 32 });
    expect(sampleSize(24, 18)).toEqual({ width: 24, height: 18 });
    expect(sampleSize(0, 0)).toEqual({ width: 32, height: 32 });
    expect(sampleSize(Number.NaN, 100)).toEqual({ width: 32, height: 32 });
  });
});

describe("classifyImagePixels", () => {
  it("keeps opaque images on the default surface", () => {
    expect(
      classifyImagePixels(rgbaBuffer(repeated([255, 255, 255, 255], 16))),
    ).toBe("default");
    expect(classifyImagePixels(rgbaBuffer(repeated([0, 0, 0, 255], 16)))).toBe(
      "default",
    );
  });

  it("picks a dark tile for transparent light artwork and light tile for dark artwork", () => {
    const lightLogo = [
      ...repeated([0, 0, 0, 0], 12),
      ...repeated([0xf0, 0xf0, 0xee, 255], 4),
    ];
    const darkLogo = [
      ...repeated([0, 0, 0, 0], 12),
      ...repeated([0x1a, 0x11, 0x28, 255], 4),
    ];
    const darkGrayLogo = [
      ...repeated([0, 0, 0, 0], 12),
      ...repeated([0x5a, 0x5a, 0x5a, 255], 4),
    ];
    expect(classifyImagePixels(rgbaBuffer(lightLogo))).toBe("dark");
    expect(classifyImagePixels(rgbaBuffer(darkLogo))).toBe("light");
    expect(classifyImagePixels(rgbaBuffer(darkGrayLogo))).toBe("light");
  });

  it("keeps mid-tone, empty, and fringe-only transparent images on the default surface", () => {
    const midTone = [
      ...repeated([0, 0, 0, 0], 8),
      ...repeated([0x66, 0x00, 0xa5, 255], 4),
      ...repeated([0xff, 0xc2, 0x3d, 255], 4),
    ];
    const fringeOnly = [
      ...repeated([0, 0, 0, 0], 12),
      ...repeated([255, 255, 255, 10], 4),
    ];
    expect(classifyImagePixels(rgbaBuffer(midTone))).toBe("default");
    expect(classifyImagePixels(rgbaBuffer(fringeOnly))).toBe("default");
    expect(classifyImagePixels(new Uint8ClampedArray())).toBe("default");
  });
});

describe("probeImageTone", () => {
  function stubBrowserProbe(behavior: {
    pixels?: Uint8ClampedArray;
    throwOnRead?: boolean;
    failLoad?: boolean;
    sync?: boolean;
    onSrcSet?: (img: { crossOrigin: string | null }, src: string) => void;
  }) {
    const instances: Array<{ crossOrigin: string | null; src: string }> = [];

    class MockImage {
      crossOrigin: string | null = null;
      naturalWidth = 4;
      naturalHeight = 4;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = "";

      get src() {
        return this._src;
      }
      set src(value: string) {
        this._src = value;
        instances.push(this);
        behavior.onSrcSet?.(this, value);
        const fire = () => {
          if (behavior.failLoad) this.onerror?.();
          else this.onload?.();
        };
        if (behavior.sync) fire();
        else queueMicrotask(fire);
      }
    }

    vi.stubGlobal("Image", MockImage);
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage: vi.fn(),
          getImageData: () => {
            if (behavior.throwOnRead) {
              throw new DOMException("Tainted canvas", "SecurityError");
            }
            return { data: behavior.pixels ?? new Uint8ClampedArray() };
          },
        }),
      }),
    });

    return instances;
  }

  it("sets crossOrigin before src, caches results, and deduplicates concurrent probes", async () => {
    const lightPixels = rgbaBuffer([
      ...repeated([0, 0, 0, 0], 12),
      ...repeated([255, 255, 255, 255], 4),
    ]);
    let seenCrossOrigin: string | null = null;
    const instances = stubBrowserProbe({
      pixels: lightPixels,
      onSrcSet: (img) => {
        seenCrossOrigin = img.crossOrigin;
      },
    });

    const [first, second] = await Promise.all([
      probeImageTone("https://example.org/logo.svg"),
      probeImageTone("https://example.org/logo.svg"),
    ]);

    expect(seenCrossOrigin).toBe("anonymous");
    expect(instances).toHaveLength(1);
    expect(first).toBe("dark");
    expect(second).toBe("dark");
    expect(cachedImageTone("https://example.org/logo.svg")).toBe("dark");
  });

  it("caches CORS SecurityError fallback but leaves transient load errors uncached", async () => {
    stubBrowserProbe({ throwOnRead: true });
    expect(await probeImageTone("https://cors-blocked.example/a.png")).toBe(
      "fallback",
    );
    expect(cachedImageTone("https://cors-blocked.example/a.png")).toBe(
      "fallback",
    );

    stubBrowserProbe({ failLoad: true });
    expect(await probeImageTone("https://broken.example/b.png")).toBe(
      "fallback",
    );
    expect(cachedImageTone("https://broken.example/b.png")).toBe(undefined);
  });

  it("does not leak pending probes when onload fires synchronously", async () => {
    const lightPixels = rgbaBuffer([
      ...repeated([0, 0, 0, 0], 12),
      ...repeated([255, 255, 255, 255], 4),
    ]);
    stubBrowserProbe({ pixels: lightPixels, sync: true });
    expect(await probeImageTone("https://sync.example/logo-0.png")).toBe(
      "dark",
    );
    for (let i = 1; i <= 205; i += 1) {
      await probeImageTone(`https://sync.example/logo-${i}.png`);
    }
    expect(cachedImageTone("https://sync.example/logo-0.png")).toBe(undefined);

    const darkPixels = rgbaBuffer([
      ...repeated([0, 0, 0, 0], 12),
      ...repeated([16, 16, 16, 255], 4),
    ]);
    stubBrowserProbe({ pixels: darkPixels, sync: true });
    expect(await probeImageTone("https://sync.example/logo-0.png")).toBe(
      "light",
    );
  });

  it("skips ephemeral blob URLs and evicts least-recently-used entries past 200", async () => {
    const darkPixels = rgbaBuffer([
      ...repeated([0, 0, 0, 0], 12),
      ...repeated([16, 16, 16, 255], 4),
    ]);
    stubBrowserProbe({ pixels: darkPixels });

    expect(await probeImageTone("blob:https://tansu.dev/temp-avatar")).toBe(
      "light",
    );
    expect(cachedImageTone("blob:https://tansu.dev/temp-avatar")).toBe(
      undefined,
    );

    for (let i = 0; i < 200; i += 1) {
      await probeImageTone(`https://example.org/logo-${i}.png`);
    }
    // Touch entry 0 so entry 1 becomes the oldest entry evicted next.
    expect(cachedImageTone("https://example.org/logo-0.png")).toBe("light");
    await probeImageTone("https://example.org/logo-200.png");
    expect(cachedImageTone("https://example.org/logo-0.png")).toBe("light");
    expect(cachedImageTone("https://example.org/logo-1.png")).toBe(undefined);
  });
});
