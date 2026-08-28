# Migrations

Applied in filename order. `20260812000000_baseline_schema.sql` reconstructs the
original ad-hoc schema (19 tables, enums, RLS enabled) so everything after it has
a base; it is idempotent and safe to re-run.

The `20260828*` migrations fix defects found by live probing on 2026-08-28 and
are documented inline with the vulnerability each one closes:

| Migration | Closes |
|---|---|
| `20260828000100` | `profiles` served every user's email + role to anonymous callers; `authenticated` could PATCH its own `role` to `admin` |
| `20260828000200` | `workspaces` / `workspace_members` RLS policies recursed infinitely, making both tables unqueryable |
| `20260828000300` | Trigger functions callable as public RPC; mutable `search_path` on SECURITY DEFINER functions; `audit_logs` had RLS on with no policies |

Apply with the Supabase CLI (`supabase db push`) or paste into the SQL editor in
filename order. All four are already applied to project `eeuynsauxefgcbbfhyug`.
