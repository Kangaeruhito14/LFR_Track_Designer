# TrackForge — agent briefing

Read this before touching anything. It exists so a fresh agent (Claude, Gemini/Antigravity, or
any other) starts with the same context instead of rediscovering it.

## 1. The spec is the contract

`LFR_Track.md` in this repo root is the build specification: **5,389 lines, 192 numbered
requirements**. It is not background reading. Load-bearing requirements:

- **§162** — the document model, the renderer, and the exporters must be three separate layers.
  One semantic design document feeds the canvas renderer, the SVG renderer, the PDF renderer and
  the Webots exporter independently. The spec calls this "one of the most important architectural
  decisions" and it is currently violated.
- **§180** — this is *not* "Canva for engineers". The editor must know what a track *is*: path,
  width, radius, junction, start, finish, obstacle, bridge, gap, arena, difficulty. That domain
  intelligence is the only real differentiator.
- **§4 / §148** — no fake buttons, no placeholder menus, no simulated success. Implement it, or
  build the backend and label the UI "Coming Soon", or ask for the missing configuration.
- **§181** — the ordered first-priority list. Do not start AI, collaboration, Webots or
  marketplace work until everything on it is genuinely excellent.
- **§147 / §182** — after each phase: run the app, check the console, test the database, test the
  core interactions, fix, re-test. Never accumulate known errors. Never assume a page looks good
  because the code compiles.

## 2. Query the knowledge graph before grepping

`graphify-out/` holds a graphify knowledge graph of this project — 332 nodes, 434 edges,
21 labelled communities, covering both the spec and the implementation.

```bash
graphify query "how does the editor persist a design?"
graphify path "TrackEditor()" "Versioned Semantic Design Document"
graphify explain "FINDING: Pen tool draws nothing"
```

The semantic layer wires each spec concept (`lfr_track_*`) and each verified audit finding
(`audit_*`) to the exact code symbols they concern, so one query walks
finding → code → requirement. Re-run `graphify update` after large changes.

## 3. Known state — read `graphify-out/AUDIT_2026-08-28.md`

That file is a live-verified audit (real browser, real database), not a code review. Headlines:
the pen tool draws nothing, Arc/Measure/Eraser are dead buttons, ~1,700 lines of editor code is
orphaned and never mounted, all 6 templates are empty, `profiles` leaks user emails to anonymous
callers, and `/app` + `/admin` authorization is client-side only. Do not re-derive these.

## 4. Running it locally

**Port 4321 is served by a different project on this machine.** `npm run dev` will report
"Another astro dev server is already running" and point you at the wrong site.

```bash
npx astro dev --port 4331
curl -s http://localhost:4331/ | grep -o '<title>[^<]*</title>'   # must say TrackForge
npx astro dev stop
```

Sign in with **Continue with Google** only — Supabase free-tier email is rate-limited to a few
messages per hour and email signup will fail mid-session.

## 5. Verification standard

A feature is done when it has been driven in a real browser and observed to work. Compiling is
not evidence. A component that nothing imports is not shipped. Report what a user can touch —
never line counts or commit counts.

Live browser testing: the `chrome-devtools` MCP server is registered globally; `puppeteer-core`
is a devDependency and system Chrome is at `/usr/bin/google-chrome` for in-session scripting.

## Astro reference

https://docs.astro.build — [routing](https://docs.astro.build/en/guides/routing/),
[components](https://docs.astro.build/en/basics/astro-components/),
[framework islands](https://docs.astro.build/en/guides/framework-components/),
[content](https://docs.astro.build/en/guides/content-collections/),
[styling](https://docs.astro.build/en/guides/styling/).
