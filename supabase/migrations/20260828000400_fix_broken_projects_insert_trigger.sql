-- ============================================================================
-- 20260828000400  Fix the trigger that made EVERY project insert fail
--
-- Found 2026-08-28 by attempting the editor's exact insert with a real user
-- token. Postgres answered:
--
--     {"code":"42703","message":"record \"new\" has no field \"template_id\""}
--
-- A plpgsql trigger on `projects` dereferences NEW.template_id, but `projects`
-- has no such column. plpgsql resolves record fields at RUN time, so this was
-- never caught at creation — it simply rejected every INSERT.
--
-- Consequence: no project has ever been saved by this application. The editor
-- reported "Saved" anyway because `saveProject` destructured only `{ data }`
-- and discarded `error` (fixed in the same change as this migration).
--
-- The fix is the one the schema wanted anyway: `projects` SHOULD carry the
-- template it was created from, both to make the trigger's reference valid and
-- to support attribution — "Based on a template by …" (LFR_Track.md §172).
-- ============================================================================

-- ── 1. Give projects the column the trigger already assumes ────────────────
alter table public.projects
  add column if not exists template_id uuid;

do $$
begin
  alter table public.projects
    add constraint projects_template_id_fkey
    foreign key (template_id) references public.templates(id) on delete set null;
exception
  when duplicate_object then null;
end $$;

create index if not exists projects_template_id_idx
  on public.projects (template_id)
  where template_id is not null;

comment on column public.projects.template_id is
  'The template this project was created from, if any. Kept for attribution '
  '(spec §172) and read by the increment_template_use trigger.';

-- ── 2. Make the counter null-safe and idempotent ───────────────────────────
-- Replacing the body outright: the original is what broke, and a blank
-- template_id (the common case — most projects start from an empty canvas)
-- must be a no-op rather than an error.
create or replace function public.increment_template_use()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.template_id is not null then
    update public.templates
       set use_count = coalesce(use_count, 0) + 1
     where id = new.template_id;
  end if;
  return new;
end;
$$;

revoke execute on function public.increment_template_use() from public, anon, authenticated;

-- ── 3. Re-attach it as an AFTER trigger ────────────────────────────────────
-- AFTER, not BEFORE: bumping another table's counter is a side effect, and it
-- should not be able to abort the insert it is counting.
--
-- The live trigger is named `on_project_created_from_template`. An earlier
-- draft of this migration dropped two names that do not exist on this
-- database, which would have left the original trigger in place alongside the
-- new one and counted every template use twice. Verified against
-- pg_get_triggerdef before writing this.
drop trigger if exists on_project_created_from_template on public.projects;
drop trigger if exists increment_template_use_trigger on public.projects;
drop trigger if exists trg_increment_template_use on public.projects;

create trigger trg_increment_template_use
  after insert on public.projects
  for each row execute function public.increment_template_use();

-- ── 3b. Remove the duplicate updated_at trigger ────────────────────────────
-- `set_projects_updated` and `set_updated_at_projects` are both BEFORE UPDATE
-- FOR EACH ROW on the same table calling the same function, so every update
-- ran it twice. Keep one.
drop trigger if exists set_projects_updated on public.projects;

-- ── 4. Guard rail ──────────────────────────────────────────────────────────
-- Prove the path works before this migration is considered applied. If an
-- insert still fails, this raises here rather than silently in a user's editor.
do $$
declare
  probe_owner uuid;
  probe_id uuid;
begin
  select id into probe_owner from public.profiles limit 1;
  if probe_owner is null then
    raise notice 'No profiles row to probe with; skipping insert self-test.';
    return;
  end if;

  insert into public.projects (owner_id, name, status)
  values (probe_owner, '__migration_probe__', 'draft')
  returning id into probe_id;

  delete from public.projects where id = probe_id;
  raise notice 'Insert self-test passed: projects accepts new rows again.';
end $$;
