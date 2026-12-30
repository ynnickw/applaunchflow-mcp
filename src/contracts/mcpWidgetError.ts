function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function widgetErrorMessage(
  value: unknown,
  action: "read" | "write" = "read",
): string | undefined {
  const outer = record(value);
  const result = outer.result ? record(outer.result) : outer;
  const structured = record(result.structuredContent);
  if (!outer.isError && !result.isError && structured.success !== false) return;
  const error = record(structured.error);
  const text = Array.isArray(result.content)
    ? result.content.map(record).find((block) => block.type === "text")?.text
    : undefined;
  return widgetRequestError(
    {
      status: error.status,
      code: error.code,
      message: error.message ?? structured.message ?? text,
    },
    action,
  );
}

export function widgetRequestError(
  {
    status,
    code,
    message,
  }: { status?: unknown; code?: unknown; message?: unknown },
  action: "read" | "write" = "read",
): string | undefined {
  if (status === 401 || code === "unauthorized" || code === "invalid_token")
    return "Your connection needs a new sign-in. Reconnect AppLaunchFlow in this chat.";
  if (
    message === "Project not found." ||
    message === "Project not found" ||
    code === "project_not_found"
  )
    return "This project isn’t available to the connected AppLaunchFlow account. Check the project link or reconnect with an account that has access.";
  if (status === 403 || code === "insufficient_scope" || code === "forbidden")
    return "The connected AppLaunchFlow account doesn’t have permission for this action. Check your permissions or reconnect with an account that has access.";
  if (
    typeof message === "string" &&
    /^These (template )?previews are no longer current\./.test(message)
  )
    return "These previews are out of date. Reopen the style picker to refresh them.";
  if (
    typeof message === "string" &&
    message.startsWith("These video options are no longer current.")
  )
    return "These video options are out of date. Reopen the video picker to refresh them.";
  if (status === 404 || code === "not_found")
    return "We couldn’t find this item. Check the link and the connected AppLaunchFlow account.";
  if (status === 429 || code === "rate_limited")
    return "AppLaunchFlow is receiving too many requests. Wait a moment and try again.";
  if (
    action === "read" &&
    ((typeof status === "number" && status >= 500) ||
      code === "UPSTREAM_TIMEOUT")
  )
    return "AppLaunchFlow couldn’t load this right now. Try opening it again in a moment.";
}
