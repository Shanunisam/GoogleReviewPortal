export const STATUS_LABELS = {
  new: "New",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
} as const;

export function stars(n: number) {
  return "★".repeat(n) + "☆".repeat(5 - n);
}

export function formatDate(d: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(d);
}
