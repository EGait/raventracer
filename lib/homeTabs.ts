export const HOME_TABS = [
  { id: "money", label: "Spending", short: "Spending" },
  { id: "trace", label: "Trace stolen funds", short: "Trace" },
] as const;

export type HomeTab = (typeof HOME_TABS)[number]["id"];

/** The tab named in ?tab=, or null (the home page shows both) when it's missing or unknown. */
export function toHomeTab(v: string | string[] | null | undefined): HomeTab | null {
  const s = Array.isArray(v) ? v[0] : v;
  return HOME_TABS.some((t) => t.id === s) ? (s as HomeTab) : null;
}
