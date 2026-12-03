# Full production deployment — 23 September 2026

Published the full local workflow implementation to https://cscreen.vercel.app.

- Deployment: dpl_7AtPQJWNSByiD93oLskCda9zHHKA, READY and promoted.
- Immutable URL: https://cscreen-6r177qjvj-42896395-s-projects.vercel.app
- Production Supabase: qhhihhyboxorzlowfqza.
- Installed migrations 10, 12–30 atomically, with approved profile mapping and first-install financial-field backfill; then v31 to enable RLS on original business tables. Historical v11 seed was skipped because its email did not match the actual authorized account.
- Both multifunction789@gmail.com and csscreen6395@gmail.com are active owners. naeseek16@gmail.com has an inactive profile; access was disabled, not permanently deleted.

## Production compatibility fixes

Preserved company identity/logo and garment specification fields from the prior production source ef2b177. Kept receipt heading ใบเสร็จ/ใบกำกับภาษี / Receipt/Tax Invoice and invoice heading ใบแจ้งหนี้ / INVOICE.

Existing multiple jobs for one invoice are preserved and marked as legacy duplicates. Invoice screens link to each job. Creating an additional duplicate is blocked; no legacy job was removed or detached. Generic allow_authenticated policies were removed from workflow-controlled tables, and inactive-account restrictions now cover all original business tables. The legacy database had RLS disabled despite containing policies; v31 explicitly enables it.

Vercel production now has the existing project's public URL and publishable key configured explicitly. Service-account secrets were not printed or copied into source.

## Verification

- 23 in-memory PostgreSQL workflow checks plus component-render checks passed.
- Reconstructed the production business schema/data in isolated PostgreSQL and rehearsed cutover. Original field values and row counts were preserved in rehearsal.
- Vercel build and TypeScript passed for all 28 routes.
- Production role checks: owner sees 80 jobs, 91 invoices, 2 assignees; disabled account sees zero jobs, invoices and receipts.
- Production transaction smoke test exercised invoice conversion/idempotency, nested garment specs, plan and item saving, partial receipt settlement, duplicate-income prevention, stock receiving/issuing/returning. The whole test transaction rolled back; no synthetic records remain.
- Original row counts after migration: 82 customers, 91 invoices, 80 jobs, 15 quotations, 65 receipts, 65 transactions, 21 suppliers, 1 cost item, 1 settings row; materials/stock-in remain empty. Original field comparison found one concurrent change in INV-1082's deposit_amount/deposit_pct. The cutover SQL does not update invoices; this change was preserved, not overwritten. All other original fields matched the pre-cutover snapshot.
- Production browser confirmed the new authenticated route redirects correctly to login. Full authenticated UI clicking was not verified in this session because a fresh application login is required after the authentication change.

## Backups and follow-up

Private logical business snapshots and schema catalogs are stored at C:/Projects/cscreen-backups/2026-09-23, outside the deployed source. They are not full physical/auth/storage backups; Docker/pg_dump was unavailable. The business snapshot was restored in the rehearsal. The exact executed v30 cutover SQL and read-only role checks are retained there.

Users should refresh and sign in again. Existing jobs without dates/assignees need real planning inputs. Historical paid receipt transactions and stock opening counts still need business reconciliation; no guessed historical transactions were added. Structured QC checklists, partial delivery, complete job costing and LINE/Facebook integration remain outside this implementation.

This was a Vercel CLI deployment. The workspace contains the source; it has not been committed/pushed to GitHub. Future Git-based deployments must include this source and migrations, rather than redeploying the old main branch. Do not rerun the first-install cutover on the already-migrated database, and do not revert only the app to the legacy version because its direct writes are now blocked by RLS.
