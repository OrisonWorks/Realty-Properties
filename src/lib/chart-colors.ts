/**
 * Chart series colours. They are CSS variables (see globals.css) with light and dark
 * values validated as a categorical palette. Kept in a plain module so both server
 * pages (legend swatches) and the client chart components can import them.
 */
export const SERIES = {
  billed: "var(--chart-billed)",
  collected: "var(--chart-collected)",
  outstanding: "var(--chart-outstanding)",
  ageing: "var(--chart-ageing)",
};
