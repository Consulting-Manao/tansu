import type { ImageTone } from "./imageTone";

export type AvatarKind = "logo" | "member";
export type AvatarSize =
  "sm" | "md" | "lg" | "hero" | "member-hero" | "preview";

export const AVATAR_SIZE_STYLES: Record<
  AvatarSize,
  { box: string; radius: string; img: string; skeleton: string; text: string }
> = {
  sm: {
    box: "size-9 text-body",
    radius: "rounded-control",
    img: "size-6 object-contain",
    skeleton: "size-6 rounded-control",
    text: "font-bold",
  },
  md: {
    box: "size-14",
    radius: "rounded-card",
    img: "size-9 rounded-control object-contain",
    skeleton: "size-9 rounded-control",
    text: "text-card font-extrabold",
  },
  lg: {
    box: "size-24 sm:size-28 lg:size-36",
    radius: "rounded-card sm:rounded-panel",
    img: "size-16 object-contain sm:size-20 lg:size-26",
    skeleton: "size-16 rounded-control sm:size-20 lg:size-26",
    text: "text-section font-extrabold",
  },
  hero: {
    box: "size-14 sm:size-24",
    radius: "rounded-card sm:rounded-panel",
    img: "size-9 object-contain sm:size-16",
    skeleton: "size-9 rounded-control sm:size-16",
    text: "text-section font-extrabold sm:text-title",
  },
  "member-hero": {
    box: "size-16 sm:size-24",
    radius: "rounded-card sm:rounded-panel",
    img: "size-10 object-contain sm:size-16",
    skeleton: "size-10 rounded-control sm:size-16",
    text: "text-section font-extrabold sm:text-title",
  },
  preview: {
    box: "size-24",
    radius: "rounded-card",
    img: "size-16 object-contain",
    skeleton: "size-16 rounded-control",
    text: "text-section font-extrabold",
  },
};

export const IMAGE_TONE_CLASS: Record<ImageTone, string> = {
  dark: "bg-paper-dark ring-1 ring-inset ring-line",
  light: "bg-paper ring-1 ring-inset ring-line",
  fallback: "ring-1 ring-inset ring-line",
  default: "",
};
