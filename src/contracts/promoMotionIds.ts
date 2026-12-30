export const STANDARD_PROMO_MOTION_IDS = [
  "hero-launch",
  "pivot-showcase",
  "slow-rotate",
  "drifting-tilt",
  "float",
  "glide-left",
  "glide-right",
  "tilt-in",
] as const;

export type StandardPromoMotionId = (typeof STANDARD_PROMO_MOTION_IDS)[number];

export const FOLD_MOTION_BASE = {
  "duo-unfold": "float",
  "duo-flip": "float",
  "duo-half-fold": "slow-rotate",
  "duo-fold-shut": "hero-launch",
} as const satisfies Record<string, StandardPromoMotionId>;

export type FoldMotionId = keyof typeof FOLD_MOTION_BASE;

export const LID_MOTION_BASE = {
  "lid-open": "float",
  "lid-turn": "slow-rotate",
  "lid-shut": "hero-launch",
} as const satisfies Record<string, StandardPromoMotionId>;

export type LidMotionId = keyof typeof LID_MOTION_BASE;

export const PROMO_MOTION_IDS = [
  ...STANDARD_PROMO_MOTION_IDS,
  "duo-unfold",
  "duo-flip",
  "duo-half-fold",
  "duo-fold-shut",
  "lid-open",
  "lid-turn",
  "lid-shut",
] as const satisfies readonly (
  | StandardPromoMotionId
  | FoldMotionId
  | LidMotionId
)[];

export type PromoMotionId = (typeof PROMO_MOTION_IDS)[number];

export function isFoldMotionId(value: unknown): value is FoldMotionId {
  return typeof value === "string" && value in FOLD_MOTION_BASE;
}

export function isLidMotionId(value: unknown): value is LidMotionId {
  return typeof value === "string" && value in LID_MOTION_BASE;
}

export function standardMotionFor(id: PromoMotionId): StandardPromoMotionId {
  if (isFoldMotionId(id)) return FOLD_MOTION_BASE[id];
  return isLidMotionId(id) ? LID_MOTION_BASE[id] : id;
}

export function isPromoMotionId(value: unknown): value is PromoMotionId {
  return (PROMO_MOTION_IDS as readonly unknown[]).includes(value);
}

export function promoMotionForChoreography(
  choreography: string | null | undefined,
): PromoMotionId {
  switch (choreography) {
    case "slide-left":
      return "glide-left";
    case "slide-right":
      return "glide-right";
    case "rotate-in":
      return "tilt-in";
    case "zoom-through":
      return "drifting-tilt";
    default:
      return "float";
  }
}

export function restYawForFrameVariant(variant: string | null | undefined) {
  if (variant === "right") return 0.32;
  if (variant === "left") return -0.32;
  return 0;
}
