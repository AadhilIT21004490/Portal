/**
 * Shared by the Insights service, charts and export (FR-2.7). Chart colours are
 * tints of the brand navy and orange (NFR-4.2), in an order checked for
 * colour-blind separation. They follow the course or source, never its rank, so
 * a filter does not repaint the others.
 */
export const SERIES_COLOURS = ["#2a4fae", "#ef7a3a", "#7390e0", "#b34b22", "#4d6dc2"] as const;
export const OTHER_COLOUR = "#a3a8b5";
/** Light to dark: the longer overdue, the darker. */
export const AGE_COLOURS = ["#f5925a", "#d9612a", "#8c3b1d"] as const;

export const NOT_RECORDED = "Not recorded";

/** Donut slices. The table beside it lists every answer. */
export const SOURCE_GROUPS = [
  { key: "facebook", label: "Facebook", sources: ["Facebook"] },
  { key: "linkedin", label: "LinkedIn", sources: ["LinkedIn"] },
  { key: "instagram", label: "Instagram", sources: ["Instagram"] },
  {
    key: "referral",
    label: "Referrals",
    sources: ["A friend or colleague", "A past ACL student"],
  },
] as const;
