export const MIN_SCREENSHOT_SELECTION = 3;
export const MIN_CREATION_SCREENSHOT_SELECTION = 1;
export const MAX_SCREENSHOT_SELECTION = 10;

const MIN_GENERATED_SCREEN_COUNT = 5;

export function getGeneratedScreenCount(sourceScreenshotCount: number): number {
  return Math.min(
    MAX_SCREENSHOT_SELECTION,
    Math.max(MIN_GENERATED_SCREEN_COUNT, Math.floor(sourceScreenshotCount)),
  );
}
