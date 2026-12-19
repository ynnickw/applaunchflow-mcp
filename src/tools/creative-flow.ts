import { CREATIVE_TOOLBOX } from "./creative-toolbox.js";

export const HOSTED_SCREENSHOT_GUIDANCE = "Check get_capabilities. Allow handheld overflow across seams. Center magnifiers on the projected screen with presentation perspective, rotation 0 and the device screenshotId. Independent content uses a distinct detachedSource.id and full sourceRegion. Report validation issues without auto-repair.";

export const CREATIVE_FLOW = [
  "For a new creative set, infer the brief from the real captures. Do not ask for design terminology or an existing variant. Follow a specific direction or an edit request directly.",
  "Begin each opening from a different dashboard template (compose_screenshot_layout with templateId and ordered sources). The template is a reference, not a rule: keep what serves the idea and freely change layout, devices, type, color, elements and rhythm until the concept is your own. Explore the openings using the first three benefits. Change the story, composition and visual idea. A color swap alone is insufficient. Give illustrations a clear relationship to the benefit and a visual anchor such as the device edge. Remove incidental stickers. For a linked magnifier use perspective and zero extra rotation so the device supplies the angle.",
  HOSTED_SCREENSHOT_GUIDANCE,
  CREATIVE_TOOLBOX,
  "Run review_screenshot_design for each draft. Inspect the returned images or collect its widget review with view_review_snapshot. Use compare_screenshot_designs for equal-scale A/B/C strips. Check spacing, seams and hierarchy at store size and inspect each magnifier in detail for duplicate UI, clipped labels and hidden controls. Fix and render again. Without pixels report visual review as incomplete.",
  "Present the best two or three polished directions as pictures with short names. Explain the difference in plain language and recommend one for this app. Let the user choose or combine ideas. If they delegate the choice, continue with the strongest. Complete and visually recheck the chosen set before saving on request.",
].join(" ");
