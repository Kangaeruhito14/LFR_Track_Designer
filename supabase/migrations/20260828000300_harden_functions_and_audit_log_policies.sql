-- ============================================================================
-- 20260828000300  Function hardening + a usable audit log
--
-- Supabase's security advisor flagged three real problems after the fixes
-- above:
--   * Every trigger function was ALSO exposed as a callable REST endpoint at
--     /rest/v1/rpc/<name>, to the anon role, as SECURITY DEFINER.
--   * Four SECURITY DEFINER functions had a mutable search_path, which lets
--     anyone able to create objects in an earlier schema shadow a call.
--   * audit_logs had RLS enabled and ZERO policies, so it silently rejected
--     every read and every write - a black hole where §86 wants a trail.
-- ============================================================================

revoke execute on function public.handle_new_user()                   from public, anon, authenticated;
revoke execute on function public.update_like_count()                 from public, anon, authenticated;
revoke execute on function public.increment_template_use()            from public, anon, authenticated;
revoke execute on function public.update_updated_at()                 from public, anon, authenticated;
revoke execute on function public.prevent_profile_privilege_change()  from public, anon, authenticated;

alter function public.handle_new_user()        set search_path = public, pg_temp;
alter function public.update_updated_at()      set search_path = public, pg_temp;
alter function public.increment_template_use() set search_path = public, pg_temp;
alter function public.update_like_count()      set search_path = public, pg_temp;

-- Belt-and-braces: even if a future policy re-opens public row access to
-- profiles, anon holds no column privilege on email or role at all.
revoke select (email, role) on public.profiles from anon;

create or replace function public.is_admin()
returns boolean language sql security definer stable
set search_path = public, pg_temp as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role in ('admin','super_admin'));
$$;

revoke execute on function public.is_admin() from public, anon;
grant  execute on function public.is_admin() to authenticated;

drop policy if exists audit_logs_select_admin on public.audit_logs;
create policy audit_logs_select_admin on public.audit_logs
  for select using (public.is_admin());

drop policy if exists audit_logs_insert_self on public.audit_logs;
create policy audit_logs_insert_self on public.audit_logs
  for insert with check (auth.uid() = actor_id);

-- An audit trail nobody can edit or erase.
revoke update, delete, truncate on public.audit_logs from anon, authenticated;
