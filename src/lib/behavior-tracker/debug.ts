function isBehaviorDebugEnabled(): boolean {
  return (
    typeof window !== "undefined" &&
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_BEHAVIOR_DEBUG === "true"
  );
}

export function behaviorDebug(
  event: string,
  data?: Record<string, unknown>,
): void {
  if (!isBehaviorDebugEnabled()) return;

  console.log(
    `%c[BehaviorDebug] ${event}`,
    "color:#2563eb;font-weight:600;",
    data ?? {},
  );
}
