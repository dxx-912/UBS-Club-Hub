/**
 * Display order of clubs within each category on the Clubs page, by slug.
 * Set by UBS. A club that isn't listed goes after the listed ones, A to Z.
 */
export const CLUB_ORDER: readonly string[] = [
  // Consulting
  "uconsulting",
  "bruin-consulting",
  "bruin-strategy-network-cyc",
  "bruin-ventures",
  "180-degrees-consulting-ucla",
  "the-bruin-group",
  "international-business-for-bruins",
  "global-research-and-consulting",
  "net-impact",
  "providence-consulting",
  "ascend-consulting-group",
  "bruin-microfinance-kiva",
  "bear-consulting",
  "bruin-studio-strategies",
  // Finance
  "bruin-asset-management",
  "bruin-hedge-fund",
  "bruin-value-investing",
  "the-bruin-investment-and-trading-group",
  "bruins-in-finance-and-banking",
  "bruin-reserve-bank",
  "impact-investing-group",
  "scholars-of-finance",
  "bruin-crypto-investment",
  // Tech
  "product-space-ucla",
  "vest-at-ucla",
  // Business fraternities
  "delta-sigma-pi",
  "sigma-eta-pi",
  "alpha-kappa-psi",
  // Other
  "bruin-real-estate-association",
  "bruin-advertising-and-marketing-team",
  "bruin-sports-business-association",
  "bruin-women-in-business",
  "business-in-entertainment-association",
  "girls-into-vc-ucla",
  "volunteer-income-tax-assistance",
  "ascend-at-ucla",
  "latin-business-student-association",
];

const POSITION = new Map(CLUB_ORDER.map((slug, i) => [slug, i]));

export function compareClubs(a: { slug: string; name: string }, b: { slug: string; name: string }): number {
  const pa = POSITION.get(a.slug) ?? CLUB_ORDER.length;
  const pb = POSITION.get(b.slug) ?? CLUB_ORDER.length;
  return pa - pb || a.name.localeCompare(b.name);
}
