# Password recovery repair — 24 September 2026

The login page previously rendered “ลืมรหัสผ่าน?” as a span without an action. Replaced it with a link to /forgot-password; added email-request and /reset-password forms. The reset page waits for the Supabase browser client's PKCE initialization, verifies the user, validates matching passwords, and calls updateUser only when the user submits. Recovery routes are reachable before login and are not redirected away by the proxy when a recovery session exists.

Supabase Auth site_url previously pointed to https://cscreen-1zhx.vercel.app. Updated it to https://cscreen.vercel.app and appended the exact https://cscreen.vercel.app/reset-password redirect, preserving the existing allowlist. The other 11 remotely configured properties were left unchanged. Config diff verified zero remaining declared updates. Private original config is backed up outside the repository at C:/Projects/cscreen-backups/auth-recovery.

Production deployment dpl_AT6tUN4BYUUwcQK3xAWZNF5QKA79 is READY and aliased to cscreen.vercel.app. Vercel CLI 59.26.0 returned Not authorized despite successful whoami/inspect; version 59.25.4 successfully deployed. Build/TypeScript passed (30 routes), and lint passed for both new pages.

Live browser check: login link opens the email request form. No recovery email was sent and no user's password was changed during verification. Email delivery and the complete successful recovery flow still require the account holder to request the email and choose their password. Open the recovery email in the same browser/device that requested it because the flow uses PKCE.

Implementation reference: https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail and https://supabase.com/docs/guides/auth/passwords.
