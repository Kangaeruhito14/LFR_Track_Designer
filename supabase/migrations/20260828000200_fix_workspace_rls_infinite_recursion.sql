-- ============================================================================
-- 20260828000200  Break the workspaces <-> workspace_members policy cycle
--
-- workspaces_select_member queried workspace_members; wm_select queried
-- workspaces; which re-entered workspaces_select_member. Postgres detected the
-- cycle and failed EVERY query against both tables with
--   "infinite recursion detected in policy for relation \"workspaces\""
-- so the entire team/workspace architecture (§99) was dead at the DB layer.
--
-- The membership lookup has to happen outside RLS. These security-definer
-- helpers do exactly that, and only ever answer about the CALLING user.
-- ============================================================================

create or replace function public.is_workspace_member(ws uuid)
returns boolean language sql security definer stable
set search_path = public, pg_temp as $$
  select exists (select 1 from public.workspace_members
                 where workspace_id = ws and user_id = auth.uid());
$$;

create or replace function public.is_workspace_owner(ws uuid)
returns boolean language sql security definer stable
set search_path = public, pg_temp as $$
  select exists (select 1 from public.workspaces
                 where id = ws and owner_id = auth.uid());
$$;

revoke execute on function public.is_workspace_member(uuid) from public, anon;
revoke execute on function public.is_workspace_owner(uuid) from public, anon;
grant  execute on function public.is_workspace_member(uuid) to authenticated;
grant  execute on function public.is_workspace_owner(uuid)  to authenticated;

drop policy if exists workspaces_select_member on public.workspaces;
create policy workspaces_select_member on public.workspaces
  for select using (public.is_workspace_member(id));

drop policy if exists wm_select on public.workspace_members;
create policy wm_select on public.workspace_members
  for select using (auth.uid() = user_id or public.is_workspace_owner(workspace_id));

-- The table previously had no write policies at all, so member management was
-- impossible even for an owner. Only the workspace owner may manage members;
-- a member may always remove themselves.
drop policy if exists workspaces_delete_own on public.workspaces;
create policy workspaces_delete_own on public.workspaces
  for delete using (auth.uid() = owner_id);

drop policy if exists wm_insert_by_owner on public.workspace_members;
create policy wm_insert_by_owner on public.workspace_members
  for insert with check (public.is_workspace_owner(workspace_id));

drop policy if exists wm_update_by_owner on public.workspace_members;
create policy wm_update_by_owner on public.workspace_members
  for update using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

drop policy if exists wm_delete_by_owner_or_self on public.workspace_members;
create policy wm_delete_by_owner_or_self on public.workspace_members
  for delete using (public.is_workspace_owner(workspace_id) or auth.uid() = user_id);
