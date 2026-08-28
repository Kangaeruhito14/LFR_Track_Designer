# scripts

## `generate-templates.mjs`

Builds the geometry for the six shipped templates and validates each one with
the editor's own validator before anything is written.

All six templates were published with `design_json.objects = []` — the site
advertised templates and handed you an empty canvas. Rather than draw them by
hand once, they are generated from `src/lib/geometry`, so the shapes, the
lengths and the radii are computed rather than asserted, and each template's
geometry matches the size, line width and challenges its own database row
declares.

```bash
npm run templates:build     # generate + validate, writes .tmp/templates.json
npm run templates:push      # upload to Supabase (needs SUPABASE_SERVICE_ROLE_KEY)
```

`templates:build` exits non-zero if any template fails validation, so a broken
track cannot reach the database.

## `push-templates.mjs`

Reads `.tmp/templates.json` and PATCHes each row by slug. Reads the project URL
and service-role key from `.env`; never commit either.
