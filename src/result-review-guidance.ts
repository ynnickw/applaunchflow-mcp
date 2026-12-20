const CONTEXT_GUIDANCE =
  "Inspect the rendered image in context if available. For a supplied snapshotId, use view_review_snapshot. " +
  "Each successful snapshot read deletes its PNG. Without a widget, request browserPreview:true on preview_layout or get_graphics_format and inspect the private single-use URL in a browser. The widget does not send follow-ups. Do not wait for a message or claim visual verification from JSON alone. ";

export const RESULT_REVIEW_GUIDANCE =
  CONTEXT_GUIDANCE +
  "Describe the edit and any visible issues briefly. If inspection is unavailable, never repeat the edit to get a preview.";

export const CURRENT_LAYOUT_REVIEW_GUIDANCE =
  "Use preview_screenshot_set for the full set (up to ten screens), including neighbors for overflow. Only assess rendered pixels. If the gallery is hidden, use preview_layout when available. " +
  "If neither preview is available, share the editor link and state that no visual check was possible.";
