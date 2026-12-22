import cx from "classnames";
import { useEffect, useState } from "react";
import { imageGround, type Ground } from "./imageGround";
import { Skeleton } from "./Loading";

/** Where it stands. Projects have a square tile, members a round one. */
const LOOKS = {
  card: { tile: "size-14 rounded-card", image: "size-9 rounded-control" },
  dialog: {
    tile: "size-24 rounded-card sm:size-28 sm:rounded-panel lg:size-36",
    image: "size-16 sm:size-20 lg:size-26",
  },
  head: {
    tile: "size-14 rounded-card text-section font-extrabold shadow-float sm:size-24 sm:rounded-panel sm:text-title",
    image: "size-9 sm:size-16",
  },
  row: { tile: "size-9 rounded-full font-bold", image: null },
  preview: { tile: "size-24 rounded-full border-2 border-action", image: null },
  member: {
    tile: "size-16 rounded-full text-section font-extrabold sm:size-24 sm:text-title",
    image: null,
  },
} satisfies Record<string, { tile: string; image: string | null }>;

const GROUNDS: Record<Ground, string> = {
  white: "bg-paper",
  dark: "bg-paper-dark",
  unknown: "bg-paper",
};

interface AvatarProps {
  look: keyof typeof LOOKS;
  /** A project's logo or a member's picture. */
  src?: string | undefined;
  alt?: string;
  /** Without an image, its first letter stands in. */
  name?: string;
  /** An image that stands in instead of the letter. */
  placeholder?: string;
  loading?: boolean;
  onError?: () => void;
}

/**
 * A project's logo or a member's picture, on a ground it can be seen on in
 * both themes, whatever its colours.
 */
export function Avatar({
  look,
  src,
  alt = "",
  name = "",
  placeholder,
  loading = false,
  onError,
}: AvatarProps) {
  const [failed, setFailed] = useState<string>();
  const [read, setRead] = useState<{ src: string; ground: Ground }>();
  const shown = src && src !== failed ? src : undefined;
  const ground = read && read.src === shown ? read.ground : "white";

  useEffect(() => {
    if (!shown) return;
    let current = true;
    void imageGround(shown).then((found) => {
      if (current) setRead({ src: shown, ground: found });
    });
    return () => {
      current = false;
    };
  }, [shown]);

  const { tile, image } = LOOKS[look];
  const fit = image ? `${image} object-contain` : "size-full object-cover";
  const empty = image
    ? `text-ink ${placeholder || loading ? "bg-sunken" : "bg-surface"}`
    : "bg-accent-soft text-accent-ink";

  return (
    <span
      className={cx(
        "flex shrink-0 items-center justify-center overflow-hidden",
        tile,
        shown ? `${GROUNDS[ground]} ring-1 ring-line ring-inset` : empty,
      )}
    >
      {shown ? (
        <img
          src={shown}
          alt={alt}
          onError={() => {
            setFailed(shown);
            onError?.();
          }}
          className={cx(fit, ground === "unknown" && "artwork-outline")}
        />
      ) : loading ? (
        <Skeleton className={fit} />
      ) : placeholder ? (
        <img src={placeholder} alt={alt} className={fit} />
      ) : (
        <span aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );
}
