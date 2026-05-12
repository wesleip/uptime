const GROUP_COLORS = [
  "#EC6608", // primary
  "#6366f1", // indigo
  "#14b8a6", // teal
  "#8b5cf6", // violet
  "#3b82f6", // blue
  "#d946ef", // fuchsia
  "#0ea5e9", // sky
  "#64748b", // slate
];

export function groupColor(id: number): string {
  return GROUP_COLORS[Math.abs(id) % GROUP_COLORS.length];
}
