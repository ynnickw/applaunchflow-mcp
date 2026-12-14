const CONTEXT_GUIDANCE =
  "Inspect the rendered image in context if available. For a supplied snapshotId, use view_review_snapshot. " +
  "The widget does not send follow-ups. Do not wait for a message or claim visual verification from JSON alone. ";

export const RESULT_REVIEW_GUIDANCE =
  CONTEXT_GUIDANCE +
  "Describe the edit and any visible issues briefly. If inspection is unavailable, never repeat the edit to get a preview.";

export const CURRENT_LAYOUT_REVIEW_GUIDANCE =
  CONTEXT_GUIDANCE +
  "If this chat cannot display the preview, share the editor link and state that no visual check was possible.";
