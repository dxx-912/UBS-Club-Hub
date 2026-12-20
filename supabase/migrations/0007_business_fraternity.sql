-- Bruin Recruiting Hub: business fraternities category
-- Adds a club category for professional business fraternities
-- (Delta Sigma Pi, Alpha Kappa Psi, Sigma Eta Pi).
-- ADD VALUE can't run inside a transaction block on older Postgres, so this
-- file has no begin/commit.

alter type club_category add value if not exists 'business_fraternity' before 'other';
