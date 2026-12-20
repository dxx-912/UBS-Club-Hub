/**
 * Extraction test cases. Each has a fixture page, a hand-written sample of
 * Claude's answer (*.model.json, for offline tests) and the events we expect
 * to save (*.expected.json, also the answer key for `npm run extraction:eval`).
 */

export type FixtureCase = {
  name: string;
  clubName: string;
  /** The URL the page is pretended to come from. */
  url: string;
  /** "Today" for the case, so dates and the past-event cutoff stay stable. */
  now: string;
};

export const FIXTURE_CASES: FixtureCase[] = [
  {
    name: "consulting-club",
    clubName: "Bruin Strategy Group",
    url: "https://bruinstrategy.org/recruitment",
    now: "2026-12-19T20:00:00.000Z",
  },
  {
    name: "google-form",
    clubName: "Bruin Investment Society",
    url: "https://docs.google.com/forms/d/e/1FAIpQLSdExample/viewform",
    now: "2026-12-19T20:00:00.000Z",
  },
];
