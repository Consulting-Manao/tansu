import cx from "classnames";
import { useEffect, useState } from "react";
import {
  AVATAR_SIZE_STYLES,
  IMAGE_TONE_CLASS,
  type AvatarKind,
  type AvatarSize,
} from "./avatarStyles";
import { Skeleton } from "./Loading";
import { cachedImageTone, probeImageTone, type ImageTone } from "./imageTone";

export type { AvatarKind, AvatarSize };

const STATIC_FALLBACKS = new Set(["/fallback-image.jpg"]);

interface AvatarProps {
  src?: string | null | undefined;
  alt?: string;
  kind?: AvatarKind;
  size?: AvatarSize;
  /** Default backing surface when artwork is opaque, mid-tone, or absent. */
  surface?: "sunken" | "surface";
  /** Show a loading skeleton while metadata is still arriving. */
  loading?: boolean;
  /** Text whose first character becomes the monogram fallback. */
  fallback?: string | undefined;
  /** Image shown when no primary URL is set or when it fails to load. */
  fallbackSrc?: string;
  /** Elevated shadow (used in page bands like ProjectHead and MemberHead). */
  elevated?: boolean;
  className?: string;
  imageClassName?: string;
  onError?: () => void;
}

/**
 * Shared project-logo and member-avatar tile. Transparent light or dark
 * artwork gets a contrasting backing tile without modifying the source image;
 * cross-origin images that block canvas reads keep rendering with an outline.
 */
export function Avatar({
  src,
  alt = "",
  kind = "logo",
  size = "md",
  surface = "sunken",
  loading = false,
  fallback,
  fallbackSrc,
  elevated = false,
  className,
  imageClassName,
  onError,
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [failedFallbackSrc, setFailedFallbackSrc] = useState<string | null>(
    null,
  );
  const [probed, setProbed] = useState<{ src: string; tone: ImageTone } | null>(
    null,
  );

  const primarySrc = src || undefined;
  const usingPrimary = !loading && !!primarySrc && failedSrc !== primarySrc;
  const usingFallback =
    !loading &&
    !usingPrimary &&
    !!fallbackSrc &&
    failedFallbackSrc !== fallbackSrc;
  const displaySrc = usingPrimary
    ? primarySrc
    : usingFallback
      ? fallbackSrc
      : undefined;

  const shouldProbe = !!displaySrc && !STATIC_FALLBACKS.has(displaySrc);
  const cachedTone = shouldProbe ? cachedImageTone(displaySrc) : undefined;
  const tone: ImageTone = !shouldProbe
    ? "default"
    : (cachedTone ?? (probed?.src === displaySrc ? probed.tone : "default"));

  useEffect(() => {
    if (!shouldProbe || cachedTone !== undefined || !displaySrc) return;
    let cancelled = false;
    void probeImageTone(displaySrc).then((nextTone) => {
      if (!cancelled) setProbed({ src: displaySrc, tone: nextTone });
    });
    return () => {
      cancelled = true;
    };
  }, [shouldProbe, cachedTone, displaySrc]);

  const styles = AVATAR_SIZE_STYLES[size];
  const baseSurface = surface === "surface" ? "bg-surface" : "bg-sunken";
  const tileToneClass = loading
    ? baseSurface
    : displaySrc
      ? tone === "fallback"
        ? `${baseSurface} ${IMAGE_TONE_CLASS.fallback}`
        : IMAGE_TONE_CLASS[tone] || baseSurface
      : kind === "member"
        ? "bg-accent-soft text-accent-ink"
        : `${baseSurface} text-ink`;

  const handleImageError = () => {
    if (usingPrimary && primarySrc) {
      setFailedSrc(primarySrc);
      onError?.();
    } else if (usingFallback && fallbackSrc) {
      setFailedFallbackSrc(fallbackSrc);
    }
  };

  return (
    <span
      data-image-tone={tone}
      className={cx(
        "flex shrink-0 items-center justify-center overflow-hidden transition-colors",
        styles.box,
        kind === "member" ? "rounded-full" : styles.radius,
        tileToneClass,
        elevated && "shadow-float",
        className,
      )}
    >
      {loading ? (
        <Skeleton
          className={
            kind === "member" ? "size-full rounded-full" : styles.skeleton
          }
        />
      ) : displaySrc ? (
        <img
          src={displaySrc}
          alt={alt}
          onError={handleImageError}
          className={cx(
            kind === "member" ? "size-full object-cover" : styles.img,
            tone === "fallback" && "artwork-outline",
            imageClassName,
          )}
        />
      ) : (
        <span aria-hidden="true" className={styles.text}>
          {(Array.from(fallback ?? "")[0] ?? "").toUpperCase()}
        </span>
      )}
    </span>
  );
}
