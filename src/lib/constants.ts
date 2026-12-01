export const PHOTO_CATEGORIES = [
  "Nature",
  "Street Photography",
  "Architecture",
  "People",
  "Abstract",
  "Everyday Moments",
  "Shadows & Light",
  "Random Captures",
] as const;

export type PhotoCategory = (typeof PHOTO_CATEGORIES)[number];

export const EMOTION_OPTIONS = [
  "Solitude",
  "Nostalgia",
  "Quiet Hope",
  "Serenity",
  "Wonder",
  "Melancholy",
  "Warmth",
  "Tension",
  "Longing",
  "Contemplation",
] as const;

export type EmotionOption = (typeof EMOTION_OPTIONS)[number];

export const REPORT_REASONS = [
  "Non-consensual or private photo",
  "Harassment or disrespectful interpretation",
  "Spam or commercial promotion",
  "Explicit or graphic content",
  "Misattributed or stolen work",
] as const;
