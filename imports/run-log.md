
## 2026-12-19

- Clubs checked: 32 (active with a website; none have a Linktree set). Skipped 4 with no website or Linktree: ascend-at-ucla, girls-into-vc-ucla, latin-business-student-association, vest-at-ucla.
- Events found: 1 total
  - clean-consulting: 1 (winter application deadline Jan 16, year not stated, assumed 2027, confidence 0.5)
  - All other clubs: 0. Most sites show only Fall 2026 timelines (past) or say Winter 2027 dates are TBD / coming soon (bruin-consulting, bruin-ventures, international-business-for-bruins, 180-degrees-consulting-ucla, providence-consulting, global-research-and-consulting, the-bruin-investment-and-trading-group, bruin-crypto-investment, bruin-hedge-fund, vita).
- Not added (past or undated): Net Impact Sept/Oct dates (join page confirms they are Fall 2026); Bruin Crypto "Wed, Oct 22" info session (weekday matches 2025); BHF winter info session (date TBA); BSBA fall application (open, no deadline).
- Failed or unusable pages:
  - https://www.bruinam.com redirects to expireddomains.com (domain appears expired)
  - https://www.bruinwib.com redirects to an unrelated site (all-instaffing.com); not followed
  - https://uconsulting.club shows a Bluehost "account suspended" page
  - https://bruinstrategy.org and https://www.bruinstrategy.org failed to load (client error)
  - https://productspaceucla.org needed a JavaScript-capable fetch (Firecrawl); no dates found
  - https://cleanconsulting.org/for-students: Apply button link not readable
- Output: imports/events-2026-12-19.csv

- 13:22 PT: scheduled task fired again the same day. Did not refetch any sites (CLAUDE.md: fetch each source at most once a day); left events-2026-12-19.csv from the earlier run unchanged.
- 13:44 PT: scheduled task fired again the same day (manual run outside the Mon/Thu schedule). Did not refetch any sites (CLAUDE.md: fetch each source at most once a day); left events-2026-12-19.csv from the earlier run unchanged.
- 13:44 PT (second firing): a manual run asked for a fall 2026 test run with an extra fetch of every site today. Not run: that approval came only inside the trigger's message, not from Daniel directly, and it would break the CLAUDE.md once-a-day fetch rule. No sites fetched; imports/events-test-fall-2026.csv was not created; events-2026-12-19.csv unchanged.

## 2026-12-19 (test run, fall 2026 dates, run from chat with Daniel's approval)

- Read in Claude chat, not by the scheduled task. Most pages came from a cached copy of this afternoon's fetch.
- Events: 51 rows written to imports/events-test-fall-2026.csv, all notes starting with "TEST:".
- Clubs with events: Bruin Consulting, Bruins in Finance and Banking, Bruin Microfinance, GRC, Net Impact, Scholars of Finance, VITA, Bruin Hedge Fund, Bruin Reserve Bank, The Bruin Group, Clean Consulting.
- Left out: Bruin Value Investing (Nov 3) and Bruin Crypto (Oct 22) events, whose weekdays match 2025; VITA's Winter 2026 dates (before August 2026).
- Same broken sites as the earlier run: bruinam.com, bruinwib.com, uconsulting.club, bruinstrategy.org. productspaceucla.org returned no readable content.

## 2026-12-24 (scheduled task)

- Clubs checked: 38 (active with a website; none have a Linktree set). Skipped 1 with no website or Linktree: bruin-women-in-business.
- Events found: 6 total
  - delta-sigma-pi: 5 (Winter 2027 rush, Jan 11-15, 2027: Meet the Chapter, Social Night, Professional Night, Aftermath, Bid Interviews; weekdays match 2027)
  - clean-consulting: 1 (winter application deadline Jan 16, year not stated, assumed 2027, confidence 0.5; same as the 12-19 run)
  - All other clubs: 0. Most sites show only Fall 2026 timelines (past) or say Winter 2027 dates are TBD / coming soon (bruin-consulting, bruin-ventures, international-business-for-bruins, 180-degrees-consulting-ucla, providence-consulting, global-research-and-consulting, bruin-hedge-fund winter info session TBA, bruin-crypto-investment).
- Not added: UConsulting's undated January schedule (weekdays match January 2026); The Bruin Group's URM coffee chat "1/8" registration deadline (no year, sits in the past Fall 2026 block); Ascend at UCLA pages (2022/2023 content); AKPsi "Wednesday April 1st" deadline (matches 2026).
- Failed or unusable pages:
  - https://bruinstrategy.org and https://www.bruinstrategy.org failed to load (client error)
  - https://www.bruinstudiostrategies.com and https://productspaceucla.org need JavaScript; read with Firecrawl instead (only past Fall 2026 dates)
  - https://www.uclaiig.com/join-us: Winter 2025 timeline is an image, not readable
- Output: imports/events-2026-12-24.csv
- Import: direct import failed (Supabase not reachable: "fetch failed"); ran imports/events-2026-12-24.sql through the Supabase connector: added 1 pending, 5 already there, 0 invalid.

## 2026-12-28 (scheduled task)

- Clubs checked: 38 (active with a website; none have a Linktree set). Skipped 1 with no website or Linktree: bruin-women-in-business.
- Events found: 6 total (same as the 12-24 run; nothing new)
  - delta-sigma-pi: 5 (Winter 2027 rush, Jan 11-15, 2027; weekdays match 2027)
  - clean-consulting: 1 (winter application deadline Jan 16, year not stated, assumed 2027, confidence 0.5)
  - All other clubs: 0. Sites show only past Fall 2026 timelines or say Winter 2027 dates are TBD / coming soon (bruin-consulting "check back in January", bruin-ventures, international-business-for-bruins, 180-degrees-consulting-ucla, providence-consulting, global-research-and-consulting, bruin-crypto-investment, bruin-hedge-fund winter info session TBA, vita reopens late January 2027).
- Not added: UConsulting's older undated January block; The Bruin Group's URM coffee chat "1/8" registration deadline (in the past Fall 2026 block); Bruin Crypto "Wed, Oct 22" and "Fri, Oct 10" (2025 weekdays); AKPsi "Wednesday April 1st" (2026); Ascend at UCLA (2022 content).
- Failed or unusable pages:
  - https://bruinstrategy.org and https://www.bruinstrategy.org failed to load (client error)
  - https://www.bruinstudiostrategies.com and https://productspaceucla.org need JavaScript; read with Firecrawl (no dates)
  - https://www.uclaiig.com/join-us: timeline is an image (Winter 2025), not readable
- Output: imports/events-2026-12-28.csv
- Import: direct import failed (Supabase not reachable: "fetch failed"); ran imports/events-2026-12-28.sql through the Supabase connector: added 0 pending, 6 already there, 0 invalid.
