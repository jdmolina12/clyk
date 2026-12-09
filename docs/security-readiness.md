# Security and production readiness — PR 45

Run locally with Node 22+: `node --test tests/*.test.mjs`. Tests use synthetic fixtures, no production credentials or records.

## Critical writes
The shared Sheets named-range lock uses the fixed ID and name `clyk_critical_write_lock_v1` on Settings!A1. Google rejects duplicate named range IDs. Critical booking, business, schedule, service, vehicle, bank and finance mutations acquire it before changing state. A known validation failure releases it; an unknown outcome or failed release can leave it held intentionally. Do not remove a lock while any request may still be in flight. For recovery, stop traffic, reconcile affected rows and Drive files and inspect audit logs, then remove the named range through Sheets only after verifying no operation is running. Never delete Settings!A1. This is not a transactional database; direct spreadsheet edits bypass the lock. Live concurrency and crash-recovery tests are mandatory before money handling.

## Sessions
Previous cookies must be replaced by signing in again. Session v2 requires the refresh token, absolute deadline, remember flag, ID token hash and matching HMAC. Firebase verifies each identity. Logout clears the browser cookies but does not globally revoke a copied refresh token. Instance-local rate limits are not distributed.

## Launch blockers
- Configure and privately retain CLYK_BANK_KEY and a separate CLYK_DOCUMENT_KEY; plan migration/rotation for existing envelopes encrypted with the service-account key. Never put keys in Sheets or repository.
- Verify encrypted document and bank round trips with synthetic fixtures in production; audit access, cleanup orphaned files and define retention/deletion.
- Test all roles in browser; cross-business and customer isolation, notifications, map and mobile landing.
- Validate shared lock behavior in live Sheets under parallel requests and failure conditions. Add a transactional datastore or equivalent guarantees before higher-volume operations.
- FinancialLedger is manual bookkeeping only. Booking payment_status is not yet reconciled with the ledger. No payment processor, transfer execution, fee rules, refunds or chargeback workflow.
- Verify backup/recovery, restricted access to Sheets and Drive, distributed rate limits, and review privacy/terms with counsel.
- Existing tables still use bounded ranges. Plan pagination/archiving and reconcile old demo rows without deleting real profiles/vehicles.

The legacy Drive setup endpoint is disabled unless CLYK_ENABLE_SETUP=true and the existing setup secret is supplied. Remove setup secrets from production after initialization. Public health endpoints still expose limited status information and need access/traffic review.
