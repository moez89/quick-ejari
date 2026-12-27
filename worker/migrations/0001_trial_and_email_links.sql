-- Self signup with trial limits, plus email link tokens.
--
-- status gains a third value: 'trial'. A trial account can use the local
-- browser pipeline and export, and is refused every paid cloud route by the
-- existing approved-only guard.
--
-- files_used counts leases (not pages) processed by a trial account. The limit
-- lives in api/quota.mjs so the number is in one place, not in the database.
ALTER TABLE users ADD COLUMN files_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN signup_ip TEXT;

CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_invites_purpose ON invites(purpose);
