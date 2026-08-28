# Graph Report - LFR Track  (2026-08-28)

## Corpus Check
- 73 files · ~178,684 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 332 nodes · 434 edges · 21 communities (16 shown, 5 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.77)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Canvas Editor Runtime Defects
- Runtime Dependencies
- Brand and Design System
- Unmounted UI Surface
- Build Toolchain
- Auth, Templates and Authorization
- Missing Document Model
- Canvas Operations Library
- TypeScript Path Config
- Parametric Track Components
- Database Security and RLS
- Grid, Snapping and Scale
- Export Pipeline
- Keyboard Shortcuts
- Testing Discipline
- Route Inventory Gap
- Schema Migration Gap
- Supabase Admin Client
- Local Dev Environment

## God Nodes (most connected - your core abstractions)
1. `TrackEditor()` - 16 edges
2. `brand` - 13 edges
3. `FINDING: ~1700 lines of editor code is orphaned and never rendered` - 11 edges
4. `enableNodeEditMode()` - 9 edges
5. `scripts` - 7 edges
6. `paths` - 7 edges
7. `NotificationBell()` - 6 edges
8. `Versioned Semantic Design Document` - 6 edges
9. `compilerOptions` - 5 edges
10. `FINDING: No semantic document model — Fabric scene JSON is the source of truth` - 5 edges

## Surprising Connections (you probably didn't know these)
- `FINDING: ~1700 lines of editor code is orphaned and never rendered` --references--> `CommandPalette()`  [EXTRACTED]
  graphify-out/AUDIT_2026-08-28.md → src/editor/CommandPalette.tsx
- `FINDING: ~1700 lines of editor code is orphaned and never rendered` --references--> `NotificationBell()`  [EXTRACTED]
  graphify-out/AUDIT_2026-08-28.md → src/components/NotificationBell.tsx
- `TrackForge (product)` --implements--> `brand`  [EXTRACTED]
  LFR_Track.md → src/config/brand.ts
- `FINDING: ~1700 lines of editor code is orphaned and never rendered` --references--> `ContextMenu()`  [EXTRACTED]
  graphify-out/AUDIT_2026-08-28.md → src/editor/ContextMenu.tsx
- `FINDING: ~1700 lines of editor code is orphaned and never rendered` --references--> `KeyboardShortcutsHelp()`  [EXTRACTED]
  graphify-out/AUDIT_2026-08-28.md → src/editor/KeyboardShortcutsHelp.tsx

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Editor surface built but never mounted** — src_editor_trackcomponentspanel_trackcomponentspanel, src_editor_validationpanel_validationpanel, src_editor_commandpalette_commandpalette, src_editor_contextmenu_contextmenu, src_editor_sharedialog_sharedialog, src_editor_keyboardshortcutshelp_keyboardshortcutshelp, src_editor_trackeditor_trackeditor [EXTRACTED 1.00]
- **Authorization and privacy gaps verified live** — audit_profiles_pii_leak, audit_client_only_authz, audit_no_plan_enforcement, audit_workspaces_rls_recursion, lfr_track_server_authorization, lfr_track_privacy_defaults [EXTRACTED 1.00]
- **Missing core engine blocking every downstream feature** — audit_no_document_model, lfr_track_semantic_document, lfr_track_renderer_separation, lfr_track_webots_export, lfr_track_export_system, audit_templates_empty [EXTRACTED 1.00]

## Communities (21 total, 5 thin omitted)

### Community 0 - "Canvas Editor Runtime Defects"
Cohesion: 0.07
Nodes (36): FINDING: bezier node editing desyncs the path it edits, FINDING: Arc, Measure and Eraser are dead buttons, FINDING: undo/redo stores full canvas JSON snapshots per mutation, FINDING: Pen tool draws nothing (Fabric v6 brush never instantiated), FINDING: unauthenticated edits fail to save silently, First Implementation Priority List, Measurement Tool, No Fake Implementation Rule (+28 more)

### Community 1 - "Runtime Dependencies"
Cohesion: 0.06
Nodes (31): astro, @astrojs/node, @astrojs/react, @astrojs/sitemap, clsx, date-fns, file-saver, jspdf (+23 more)

### Community 2 - "Brand and Design System"
Cohesion: 0.11
Nodes (13): FINDING: Inter never loads — the whole site renders in fallback system-ui, FINDING: homepage title renders the brand twice, Design Tokens and Component Library, TrackForge (product), currentYear, brand, colors, navLinks (+5 more)

### Community 3 - "Unmounted UI Surface"
Cohesion: 0.07
Nodes (14): FINDING: plan limits are stored but never enforced anywhere, Notification, NotificationBell(), Props, ShareDialog(), isRateLimited(), POST(), prerender (+6 more)

### Community 4 - "Build Toolchain"
Cohesion: 0.07
Nodes (28): description, devDependencies, puppeteer-core, tailwindcss, @tailwindcss/vite, @types/react, @types/react-dom, typescript (+20 more)

### Community 5 - "Auth, Templates and Authorization"
Cohesion: 0.10
Nodes (8): FINDING: all /app and /admin authorization is client-side only, FINDING: All 6 templates contain zero objects, Server-Side Authorization, Editable Template System, onRequest, loadTemplates(), loadProfile(), showNotFound()

### Community 6 - "Missing Document Model"
Cohesion: 0.11
Nodes (20): FINDING: No semantic document model — Fabric scene JSON is the source of truth, FINDING: ~1700 lines of editor code is orphaned and never rendered, Robotics Track Component Library, Domain-Intelligent Track Model, Document Model / Renderer / Exporter Separation, Versioned Semantic Design Document, Track Validation Engine, Webots Simulation Export (+12 more)

### Community 8 - "TypeScript Path Config"
Cohesion: 0.10
Nodes (19): astro/tsconfigs/strict, src/components/*, src/config/*, src/editor/*, src/layouts/*, src/lib/*, src/styles/*, compilerOptions (+11 more)

### Community 9 - "Parametric Track Components"
Cohesion: 0.17
Nodes (16): Parametric Smart Components, createArc(), createBridge(), createCheckpoint(), createGap(), createJunction(), createSCurve(), createStartFinish() (+8 more)

### Community 10 - "Database Security and RLS"
Cohesion: 0.15
Nodes (11): FINDING: profiles table leaks every user email to anonymous callers, FINDING: workspaces and workspace_members RLS policies infinitely recurse, Privacy-Friendly Defaults, Row Level Security On Every Table, getUser(), getUserProfile(), requireAuth(), uploadAvatar() (+3 more)

### Community 11 - "Grid, Snapping and Scale"
Cohesion: 0.21
Nodes (10): FINDING: the grid is a CSS background that ignores zoom and pan, Real-World Scale System, Snapping and Smart Guides, DEFAULT_GRID, GridConfig, pxToUnit(), snapObjectToGrid(), snapToGrid() (+2 more)

### Community 12 - "Export Pipeline"
Cohesion: 0.33
Nodes (6): Multi-Format Export System, downloadFile(), exportAsJSON(), exportAsPDF(), exportAsPNG(), exportAsSVG()

### Community 13 - "Keyboard Shortcuts"
Cohesion: 0.38
Nodes (5): KeyboardShortcutsHelp(), Props, getShortcutsByCategory(), Shortcut, SHORTCUTS

### Community 14 - "Testing Discipline"
Cohesion: 0.67
Nodes (3): FINDING: zero tests despite vitest being installed, Phase-by-Phase Build Rule, Unit / Integration / E2E Testing

## Knowledge Gaps
- **85 isolated node(s):** `name`, `type`, `version`, `description`, `node` (+80 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Versioned Semantic Design Document` connect `Missing Document Model` to `Grid, Snapping and Scale`, `Auth, Templates and Authorization`?**
  _High betweenness centrality (0.202) - this node is a cross-community bridge._
- **Why does `FINDING: ~1700 lines of editor code is orphaned and never rendered` connect `Missing Document Model` to `Canvas Editor Runtime Defects`, `Unmounted UI Surface`, `Canvas Operations Library`, `Grid, Snapping and Scale`, `Export Pipeline`, `Keyboard Shortcuts`?**
  _High betweenness centrality (0.188) - this node is a cross-community bridge._
- **Why does `Editable Template System` connect `Auth, Templates and Authorization` to `Missing Document Model`?**
  _High betweenness centrality (0.186) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `TrackEditor()` (e.g. with `exportAsPNG()` and `exportAsSVG()`) actually correct?**
  _`TrackEditor()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `type`, `version` to the rest of the system?**
  _85 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Canvas Editor Runtime Defects` be split into smaller, more focused modules?**
  _Cohesion score 0.06871035940803383 - nodes in this community are weakly interconnected._
- **Should `Runtime Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.06451612903225806 - nodes in this community are weakly interconnected._