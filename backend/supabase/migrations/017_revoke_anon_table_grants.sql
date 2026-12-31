-- 017_revoke_anon_table_grants.sql
-- Defense-in-depth hardening (Pre-Launch Security Audit Check 4.5):
-- All 76 public tables already have RLS enabled. Revoke direct table privileges
-- from anon/authenticated on remaining non-accounting tables because the app
-- accesses PostgreSQL exclusively through server-side Next.js API routes.
-- Safe, idempotent, non-destructive: does NOT delete or alter any rows.

begin;

revoke all on table public.blocked_ips from public, anon, authenticated;
revoke all on table public.campus_facilities from public, anon, authenticated;
revoke all on table public.exam_import_drafts from public, anon, authenticated;
revoke all on table public.exam_result_imports from public, anon, authenticated;
revoke all on table public.gallery from public, anon, authenticated;
revoke all on table public.mandatory_disclosure_content from public, anon, authenticated;
revoke all on table public.mandatory_disclosures from public, anon, authenticated;
revoke all on table public.notices from public, anon, authenticated;
revoke all on table public.school_books from public, anon, authenticated;
revoke all on table public.school_events from public, anon, authenticated;
revoke all on table public.school_exam_results from public, anon, authenticated;
revoke all on table public.school_staff from public, anon, authenticated;
revoke all on table public.security_ai_config from public, anon, authenticated;
revoke all on table public.website_images from public, anon, authenticated;

commit;
