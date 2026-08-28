-- ============================================================================
-- 20260828000100  Fix profile PII exposure and role privilege escalation
--
-- Two vulnerabilities found by live probing on 2026-08-28:
--
--   1. PII LEAK.  Policy `profiles_select_public` was `USING (true)` for role
--      `public`, so an anonymous caller holding only the anon key could read
--      every row of `profiles` — including `email` and `role`. RLS is row-level,
--      not column-level, so a permissive row policy exposes every column.
--      Reproduced: GET /rest/v1/profiles?select=* returned populated emails.
--      Violates LFR_Track.md §144 (never publicly expose email).
--
--   2. ROLE ESCALATION.  `authenticated` holds unrestricted UPDATE on
--      `profiles`, and `profiles_update_own` only constrains the ROW
--      (auth.uid() = id), not the COLUMNS. Any signed-in user could therefore
--      PATCH their own row with {"role":"admin"} and grant themselves admin.
--      Violates §82 ("never trust client-provided roles") and would defeat the
--      server-side admin gate that reads profiles.role.
--
-- Fix: the base table becomes own-row-only, a narrow view carries the public
-- directory, and the privileged columns are revoked at the grant layer so that
-- even a future permissive policy cannot re-expose them.
-- ============================================================================

-- ── 1. Remove the blanket public read ──────────────────────────────────────
drop policy if exists profiles_select_public on public.profiles;

-- Own row stays readable (settings page, auth helpers).
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);

-- ── 2. Public directory view: safe columns only ────────────────────────────
-- Runs with the view owner's rights so it can serve every row, but it can only
-- ever project the columns named here. `email` and `role` are absent by
-- construction, not by policy.
drop view if exists public.public_profiles;
create view public.public_profiles
with (security_invoker = false) as
select
  id,
  display_name,
  username,
  avatar_url,
  bio,
  organization,
  robotics_club,
  experience_level,
  created_at
from public.profiles;

comment on view public.public_profiles is
  'Public-safe projection of profiles for designer attribution and /profile/[username]. '
  'Deliberately owner-rights (security_invoker=false) so it can serve all rows, but it '
  'projects only non-sensitive columns — email and role are structurally absent.';

grant select on public.public_profiles to anon, authenticated;

-- ── 3. Close the role-escalation hole at the grant layer ───────────────────
-- Revoke table-wide UPDATE, then re-grant only the columns a user may edit.
-- role, email, id and created_at are now unwritable by any client-side caller;
-- only the service role (which bypasses grants) can change them.
revoke update on public.profiles from anon, authenticated;

grant update (
  display_name,
  username,
  avatar_url,
  bio,
  country,
  organization,
  robotics_club,
  experience_level,
  preferred_units,
  theme_preference,
  locale,
  onboarding_completed,
  updated_at
) on public.profiles to authenticated;

-- Anonymous callers have no business writing profiles at all.
revoke insert, update, delete on public.profiles from anon;

-- ── 4. Defence in depth: block role changes even if a grant is restored ────
create or replace function public.prevent_profile_privilege_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- The service role connects as a superuser-ish role and is exempt; every
  -- other caller is frozen out of the privileged columns.
  if current_setting('request.jwt.claims', true) is not null
     and coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') <> 'service_role'
  then
    if new.role is distinct from old.role then
      raise exception 'profiles.role cannot be changed by the client';
    end if;
    if new.email is distinct from old.email then
      raise exception 'profiles.email cannot be changed by the client';
    end if;
    if new.id is distinct from old.id then
      raise exception 'profiles.id is immutable';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_privilege_change on public.profiles;
create trigger trg_prevent_profile_privilege_change
  before update on public.profiles
  for each row execute function public.prevent_profile_privilege_change();

-- ── 5. TRUNCATE is not subject to RLS. No client role should hold it. ──────
revoke truncate on public.profiles from anon, authenticated;
