-- ============================================================================
-- 20260812000000  BASELINE
--
-- The 19 application tables were originally created through ad-hoc MCP calls
-- with no migration history, which meant the schema could not be rebuilt,
-- reviewed or rolled back (LFR_Track.md §115 requires versioned migrations).
--
-- This file reconstructs that starting state from live introspection on
-- 2026-08-28 so every later change has a base to build on. It is written to be
-- idempotent: running it against the existing database is a no-op.
--
-- NOTE: RLS policies are NOT in this file. The policies as they existed at
-- baseline contained two defects (a public read on profiles that leaked email,
-- and a mutually recursive pair on workspaces/workspace_members). Reproducing
-- them here would reintroduce both. Policies are established by the migrations
-- dated 20260828* instead.
-- ============================================================================

create extension if not exists "uuid-ossp";

-- ── Enums ──────────────────────────────────────────────────────────────────
do $$ begin create type experience_level    as enum ('beginner','intermediate','advanced'); exception when duplicate_object then null; end $$;
do $$ begin create type measurement_unit    as enum ('mm','cm','m','inch');                 exception when duplicate_object then null; end $$;
do $$ begin create type user_role           as enum ('user','creator','moderator','support','admin','super_admin'); exception when duplicate_object then null; end $$;
do $$ begin create type project_visibility  as enum ('private','unlisted','public');        exception when duplicate_object then null; end $$;
do $$ begin create type project_status      as enum ('draft','published','archived');       exception when duplicate_object then null; end $$;
do $$ begin create type workspace_role      as enum ('owner','admin','editor','viewer');    exception when duplicate_object then null; end $$;
do $$ begin create type subscription_status as enum ('active','trialing','past_due','canceled','incomplete'); exception when duplicate_object then null; end $$;
do $$ begin create type notification_type   as enum ('project_shared','export_ready','template_published','subscription_changed','security_event','system'); exception when duplicate_object then null; end $$;
do $$ begin create type contact_category    as enum ('general','support','billing','bug','feature','partnership'); exception when duplicate_object then null; end $$;
do $$ begin create type report_reason       as enum ('spam','copyright','abuse','malicious','inappropriate','other'); exception when duplicate_object then null; end $$;
do $$ begin create type report_status       as enum ('pending','reviewing','resolved','dismissed'); exception when duplicate_object then null; end $$;

-- ── Tables (ordered so foreign keys resolve) ───────────────────────────────
create table if not exists public.profiles (
  id uuid not null,
  email text,
  display_name text,
  username text,
  avatar_url text,
  bio text,
  country text,
  organization text,
  robotics_club text,
  experience_level experience_level default 'beginner'::experience_level,
  preferred_units measurement_unit default 'mm'::measurement_unit,
  theme_preference text default 'dark'::text,
  locale text default 'en'::text,
  role user_role default 'user'::user_role,
  onboarding_completed boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint profiles_pkey primary key (id),
  constraint profiles_username_key unique (username),
  constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade
);

create table if not exists public.workspaces (
  id uuid not null default uuid_generate_v4(),
  name text not null,
  slug text,
  owner_id uuid not null,
  description text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint workspaces_pkey primary key (id),
  constraint workspaces_slug_key unique (slug),
  constraint workspaces_owner_id_fkey foreign key (owner_id) references public.profiles(id) on delete cascade
);

create table if not exists public.workspace_members (
  id uuid not null default uuid_generate_v4(),
  workspace_id uuid not null,
  user_id uuid not null,
  role workspace_role default 'viewer'::workspace_role,
  created_at timestamptz default now(),
  constraint workspace_members_pkey primary key (id),
  constraint workspace_members_workspace_id_user_id_key unique (workspace_id, user_id),
  constraint workspace_members_workspace_id_fkey foreign key (workspace_id) references public.workspaces(id) on delete cascade,
  constraint workspace_members_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade
);

create table if not exists public.folders (
  id uuid not null default uuid_generate_v4(),
  owner_id uuid not null,
  workspace_id uuid,
  parent_id uuid,
  name text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint folders_pkey primary key (id),
  constraint folders_owner_id_fkey foreign key (owner_id) references public.profiles(id) on delete cascade,
  constraint folders_parent_id_fkey foreign key (parent_id) references public.folders(id) on delete cascade,
  constraint folders_workspace_id_fkey foreign key (workspace_id) references public.workspaces(id) on delete set null
);

create table if not exists public.projects (
  id uuid not null default uuid_generate_v4(),
  owner_id uuid not null,
  workspace_id uuid,
  folder_id uuid,
  name text not null default 'Untitled Track'::text,
  description text,
  slug text,
  thumbnail_url text,
  design_json jsonb default '{}'::jsonb,
  document_version integer default 1,
  canvas_width numeric default 6000,
  canvas_height numeric default 6000,
  unit measurement_unit default 'mm'::measurement_unit,
  scale text default '1:1'::text,
  line_width numeric default 20,
  background_type text default 'white'::text,
  visibility project_visibility default 'private'::project_visibility,
  status project_status default 'draft'::project_status,
  is_favorite boolean default false,
  tags text[] default '{}'::text[],
  difficulty text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_opened_at timestamptz default now(),
  deleted_at timestamptz,
  constraint projects_pkey primary key (id),
  constraint projects_owner_id_fkey foreign key (owner_id) references public.profiles(id) on delete cascade,
  constraint projects_workspace_id_fkey foreign key (workspace_id) references public.workspaces(id) on delete set null,
  constraint projects_folder_id_fkey foreign key (folder_id) references public.folders(id) on delete set null
);

create table if not exists public.project_versions (
  id uuid not null default uuid_generate_v4(),
  project_id uuid not null,
  version_number integer not null,
  created_by uuid,
  snapshot jsonb not null,
  message text,
  created_at timestamptz default now(),
  constraint project_versions_pkey primary key (id),
  constraint project_versions_project_id_version_number_key unique (project_id, version_number),
  constraint project_versions_project_id_fkey foreign key (project_id) references public.projects(id) on delete cascade,
  constraint project_versions_created_by_fkey foreign key (created_by) references public.profiles(id) on delete set null
);

create table if not exists public.project_shares (
  id uuid not null default uuid_generate_v4(),
  project_id uuid not null,
  shared_by uuid not null,
  shared_with uuid,
  share_token text,
  permission text default 'view'::text,
  created_at timestamptz default now(),
  expires_at timestamptz,
  constraint project_shares_pkey primary key (id),
  constraint project_shares_share_token_key unique (share_token),
  constraint project_shares_project_id_fkey foreign key (project_id) references public.projects(id) on delete cascade,
  constraint project_shares_shared_by_fkey foreign key (shared_by) references public.profiles(id) on delete cascade,
  constraint project_shares_shared_with_fkey foreign key (shared_with) references public.profiles(id) on delete cascade
);

create table if not exists public.assets (
  id uuid not null default uuid_generate_v4(),
  owner_id uuid not null,
  project_id uuid,
  file_name text not null,
  file_type text not null,
  file_size integer,
  storage_path text not null,
  public_url text,
  created_at timestamptz default now(),
  constraint assets_pkey primary key (id),
  constraint assets_owner_id_fkey foreign key (owner_id) references public.profiles(id) on delete cascade,
  constraint assets_project_id_fkey foreign key (project_id) references public.projects(id) on delete cascade
);

create table if not exists public.template_categories (
  id uuid not null default uuid_generate_v4(),
  name text not null,
  slug text not null,
  description text,
  sort_order integer default 0,
  created_at timestamptz default now(),
  constraint template_categories_pkey primary key (id),
  constraint template_categories_slug_key unique (slug)
);

create table if not exists public.templates (
  id uuid not null default uuid_generate_v4(),
  category_id uuid,
  created_by uuid,
  name text not null,
  slug text not null,
  description text,
  preview_url text,
  design_json jsonb not null default '{}'::jsonb,
  difficulty text,
  approximate_size text,
  line_width numeric default 20,
  challenges text[] default '{}'::text[],
  tags text[] default '{}'::text[],
  is_published boolean default false,
  is_featured boolean default false,
  use_count integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint templates_pkey primary key (id),
  constraint templates_slug_key unique (slug),
  constraint templates_category_id_fkey foreign key (category_id) references public.template_categories(id) on delete set null,
  constraint templates_created_by_fkey foreign key (created_by) references public.profiles(id) on delete set null
);

create table if not exists public.public_designs (
  id uuid not null default uuid_generate_v4(),
  project_id uuid not null,
  published_by uuid not null,
  title text not null,
  slug text not null,
  description text,
  preview_url text,
  difficulty text,
  tags text[] default '{}'::text[],
  like_count integer default 0,
  use_count integer default 0,
  is_featured boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint public_designs_pkey primary key (id),
  constraint public_designs_slug_key unique (slug),
  constraint public_designs_project_id_fkey foreign key (project_id) references public.projects(id) on delete cascade,
  constraint public_designs_published_by_fkey foreign key (published_by) references public.profiles(id) on delete cascade
);

create table if not exists public.likes (
  id uuid not null default uuid_generate_v4(),
  user_id uuid not null,
  design_id uuid not null,
  created_at timestamptz default now(),
  constraint likes_pkey primary key (id),
  constraint likes_user_id_design_id_key unique (user_id, design_id),
  constraint likes_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade,
  constraint likes_design_id_fkey foreign key (design_id) references public.public_designs(id) on delete cascade
);

create table if not exists public.reports (
  id uuid not null default uuid_generate_v4(),
  reporter_id uuid not null,
  design_id uuid,
  reason report_reason not null,
  description text,
  status report_status default 'pending'::report_status,
  reviewed_by uuid,
  created_at timestamptz default now(),
  resolved_at timestamptz,
  constraint reports_pkey primary key (id),
  constraint reports_reporter_id_fkey foreign key (reporter_id) references public.profiles(id) on delete cascade,
  constraint reports_design_id_fkey foreign key (design_id) references public.public_designs(id) on delete cascade,
  constraint reports_reviewed_by_fkey foreign key (reviewed_by) references public.profiles(id)
);

create table if not exists public.plans (
  id text not null,
  name text not null,
  price_monthly numeric default 0,
  price_yearly numeric default 0,
  stripe_price_id_monthly text,
  stripe_price_id_yearly text,
  project_limit integer default 10,
  storage_limit_mb integer default 50,
  features jsonb default '[]'::jsonb,
  is_active boolean default true,
  sort_order integer default 0,
  created_at timestamptz default now(),
  constraint plans_pkey primary key (id)
);

create table if not exists public.subscriptions (
  id uuid not null default uuid_generate_v4(),
  user_id uuid not null,
  plan_id text not null,
  stripe_customer_id text,
  stripe_subscription_id text,
  status subscription_status default 'active'::subscription_status,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint subscriptions_pkey primary key (id),
  constraint subscriptions_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade,
  constraint subscriptions_plan_id_fkey foreign key (plan_id) references public.plans(id)
);

create table if not exists public.notifications (
  id uuid not null default uuid_generate_v4(),
  user_id uuid not null,
  type notification_type not null,
  title text not null,
  message text,
  data jsonb default '{}'::jsonb,
  is_read boolean default false,
  created_at timestamptz default now(),
  constraint notifications_pkey primary key (id),
  constraint notifications_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade
);

create table if not exists public.contact_messages (
  id uuid not null default uuid_generate_v4(),
  name text not null,
  email text not null,
  subject text,
  message text not null,
  category contact_category default 'general'::contact_category,
  is_read boolean default false,
  replied_at timestamptz,
  created_at timestamptz default now(),
  constraint contact_messages_pkey primary key (id)
);

create table if not exists public.audit_logs (
  id uuid not null default uuid_generate_v4(),
  actor_id uuid,
  action text not null,
  resource_type text,
  resource_id text,
  metadata jsonb default '{}'::jsonb,
  ip_address inet,
  created_at timestamptz default now(),
  constraint audit_logs_pkey primary key (id),
  constraint audit_logs_actor_id_fkey foreign key (actor_id) references public.profiles(id) on delete set null
);

create table if not exists public.feature_flags (
  id text not null,
  description text,
  is_enabled boolean default false,
  updated_by uuid,
  updated_at timestamptz default now(),
  constraint feature_flags_pkey primary key (id),
  constraint feature_flags_updated_by_fkey foreign key (updated_by) references public.profiles(id)
);

-- ── RLS on, every table. Policies live in the 20260828* migrations. ────────
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','workspaces','workspace_members','folders','projects','project_versions',
    'project_shares','assets','template_categories','templates','public_designs','likes',
    'reports','plans','subscriptions','notifications','contact_messages','audit_logs','feature_flags'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
