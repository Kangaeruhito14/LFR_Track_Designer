# Graph Report - LFR Track  (2026-12-28)

## Corpus Check
- 308 files · ~240,522 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2403 nodes · 10756 edges · 100 communities (87 shown, 13 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 124 edges (avg confidence: 0.69)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `77da7f4c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- First Implementation Priority List
- browser.ts
- site/facts.ts
- Palette.tsx
- package.json
- Server-Side Authorization
- Versioned Semantic Design Document
- points.ts
- compilerOptions
- Parametric Smart Components
- Privacy-Friendly Defaults
- Snapping and Smart Guides
- Document Model / Renderer / Exporter Separation
- Input
- Phase-by-Phase Build Rule
- Required Page Inventory
- Versioned SQL Migrations
- support/build.ts
- build.mjs
- Layers.tsx
- vec.ts
- table.ts
- path.ts
- paths.ts
- commands/files.ts
- select.ts
- Vec
- fields.tsx
- import.test.ts
- parse.ts
- output.ts
- pdf/index.ts
- TrackDocument
- list.ts
- document.test.ts
- hostile.test.ts
- export/svg.ts
- storage.test.ts
- Print.tsx
- panels/Drive.tsx
- Library.tsx
- track.ts
- nodes.ts
- store.ts
- add
- units.ts
- buildScene
- tools/place.ts
- templates/index.ts
- currentDoc
- check.ts
- draft.ts
- useStudio
- rules/types.ts
- rules/report.ts
- clearance.ts
- analysis.ts
- make.ts
- pen.ts
- junctions.ts
- newId
- document/types.ts
- Design: the account-free, local-first rebuild
- robot/drive.ts
- Studio.tsx
- How TrackForge is built
- dxf.ts
- Share.tsx
- Checks.tsx
- fix.ts
- catalog.ts
- geometry/bounds.ts
- corpus/tracks.ts
- tiles.tsx
- compute
- ink.ts
- architecture.test.ts
- Rules.tsx
- Report.astro
- TrackForge: briefing for agents
- TrackForge
- state/parts.ts
- pictures.mjs
- worker.js
- 4. Approaches considered
- vercel.json
- headers.test.ts
- Design Tokens and Component Library
- No Fake Implementation Rule
- Row Level Security On Every Table
- TrackForge (product)
- messages.ts
- cleanParams

## God Nodes (most connected - your core abstractions)
1. `TrackDocument` - 124 edges
2. `Vec` - 119 edges
3. `currentDoc()` - 94 edges
4. `get` - 93 edges
5. `sub()` - 85 edges
6. `useStudio` - 84 edges
7. `edit()` - 80 edges
8. `dist()` - 70 edges
9. `say()` - 56 edges
10. `buildScene()` - 55 edges

## Surprising Connections (you probably didn't know these)
- `open()` --calls--> `parseDocument()`  [EXTRACTED]
  tests/hostile.test.ts → src/core/document/parse.ts
- `everything()` --calls--> `findBends()`  [EXTRACTED]
  tests/hostile.test.ts → src/core/analysis/bends.ts
- `drawing()` --calls--> `factsOf()`  [EXTRACTED]
  tests/e2e/files.e2e.ts → src/core/analysis/facts.ts
- `component()` --calls--> `cleanParams()`  [EXTRACTED]
  tests/support/build.ts → src/core/components/catalog.ts
- `board()` --calls--> `createDocument()`  [EXTRACTED]
  tests/support/build.ts → src/core/document/create.ts

## Import Cycles
- None detected.

## Communities (100 total, 13 thin omitted)

### Community 0 - "First Implementation Priority List"
Cohesion: 0.50
Nodes (4): First Implementation Priority List, Measurement Tool, Node Editor, Pen Tool (Bezier)

### Community 1 - "browser.ts"
Cohesion: 0.07
Nodes (68): writeDocument(), findTemplate(), Board, boardOf(), by(), choose(), chooseFile(), click() (+60 more)

### Community 2 - "site/facts.ts"
Cohesion: 0.07
Nodes (23): FOOTER, Link, NAV, SITE, facts, getStaticPaths, [met, broken, manual], others (+15 more)

### Community 3 - "Palette.tsx"
Cohesion: 0.09
Nodes (37): CONTENTS, isMac(), isTyping(), keyOf(), NAMES, showKeys(), GROUPS, KeyGroup (+29 more)

### Community 4 - "package.json"
Cohesion: 0.04
Nodes (47): @astrojs/check, @astrojs/react, @astrojs/sitemap, fake-indexeddb, @fontsource-variable/archivo, @fontsource-variable/jetbrains-mono, dependencies, astro (+39 more)

### Community 6 - "Versioned Semantic Design Document"
Cohesion: 0.40
Nodes (6): Robotics Track Component Library, Domain-Intelligent Track Model, Real-World Scale System, Versioned Semantic Design Document, Editable Template System, Track Validation Engine

### Community 7 - "points.ts"
Cohesion: 0.08
Nodes (80): portsOf(), closeLine(), connectLines(), convertToLines(), joinLines(), pathElement(), reattach(), rehome() (+72 more)

### Community 8 - "compilerOptions"
Cohesion: 0.10
Nodes (19): astro.config.mjs, astro/tsconfigs/strict, .astro/types.d.ts, dist, node_modules, src/**/*, tests/**/*, vitest.config.ts (+11 more)

### Community 12 - "Document Model / Renderer / Exporter Separation"
Cohesion: 0.67
Nodes (3): Multi-Format Export System, Document Model / Renderer / Exporter Separation, Webots Simulation Export

### Community 13 - "Input"
Cohesion: 0.28
Nodes (4): Canvas(), Input, setCursor(), At

### Community 17 - "support/build.ts"
Cohesion: 0.15
Nodes (37): lineDoc(), course(), findPath(), ZoneElement, settings, zone, dark(), area() (+29 more)

### Community 18 - "build.mjs"
Cohesion: 0.48
Nodes (4): address(), filesToStore(), LEAVE_OUT, offline()

### Community 19 - "Layers.tsx"
Cohesion: 0.12
Nodes (22): nameOf(), KeepPart(), suggestion(), changeLayer(), ICON, LayerBlock(), Layers(), moveLayer() (+14 more)

### Community 20 - "vec.ts"
Cohesion: 0.10
Nodes (70): refine(), partsInside(), verticesOf(), turned(), insideOutline(), anchorToS(), flattenSegments(), resolve() (+62 more)

### Community 21 - "table.ts"
Cohesion: 0.10
Nodes (33): kindName(), TRUE_SIZE, canFlip(), chosen(), looseChosen(), sameKind(), hasCopied(), Flag (+25 more)

### Community 22 - "path.ts"
Cohesion: 0.12
Nodes (32): cache, findBends(), courseOf(), curvatureOf(), SpeedEstimate, cache, stretchesOf(), exportCsv() (+24 more)

### Community 23 - "paths.ts"
Cohesion: 0.07
Nodes (63): AIM, along(), straightRun(), bendChanges(), box(), elementBounds(), textRoom(), AnchorPoint (+55 more)

### Community 24 - "commands/files.ts"
Cohesion: 0.11
Nodes (36): LIMITS, MOST_BYTES, pickFile(), pickFiles(), BadImage, bitmapOf(), draw(), hasAlpha() (+28 more)

### Community 25 - "select.ts"
Cohesion: 0.07
Nodes (35): makeText(), countOf(), formatLength(), useImport, Choice, Import(), UNITS, Facts() (+27 more)

### Community 26 - "Vec"
Cohesion: 0.06
Nodes (53): Axis, Vertex, areaOf(), Cells, cutsBy(), inside(), loopsOf(), mayMeet() (+45 more)

### Community 27 - "fields.tsx"
Cohesion: 0.09
Nodes (49): OrderMove, placeAlong(), ALIGNS, Along(), Area(), AreaSize(), CAPS, Dashes() (+41 more)

### Community 28 - "import.test.ts"
Cohesion: 0.09
Nodes (48): Affine, applyAffine(), compose(), IDENTITY, keepsCircles(), mapContour(), scaleOf(), Drawing (+40 more)

### Community 29 - "parse.ts"
Cohesion: 0.11
Nodes (37): BOARD_PRESETS, BoardPreset, DEFAULT_LAYERS, ID_PATTERN, migrate(), Raw, STEPS, assets() (+29 more)

### Community 30 - "output.ts"
Cohesion: 0.18
Nodes (23): download(), fileName(), chunk(), crc32(), drawTile(), MOST_PIXELS, pngSize(), scenePng() (+15 more)

### Community 31 - "pdf/index.ts"
Cohesion: 0.13
Nodes (29): ImageAsset, bytesOf(), deflate(), PdfFile, imageOf(), pagesToPdf(), PdfOptions, PdfResult (+21 more)

### Community 32 - "TrackDocument"
Cohesion: 0.11
Nodes (40): factsOf(), TrackFacts, trackPaths(), TrackDocument, CLUSTER_MM, contextOf(), checkTrack(), Contacts (+32 more)

### Community 33 - "list.ts"
Cohesion: 0.10
Nodes (49): thumbnail(), Amount, asCopy(), Backup, isBackup(), makeBackup(), restoreBackup(), cleanUpFirstVersion() (+41 more)

### Community 34 - "document.test.ts"
Cohesion: 0.14
Nodes (40): boundsOf(), boundsOfAll(), alignElements(), Alignment, anchorOf(), attachedTo(), centreContent(), copyElements() (+32 more)

### Community 35 - "hostile.test.ts"
Cohesion: 0.29
Nodes (5): cornerRadius(), estimateSpeed(), everything(), open(), Raw

### Community 36 - "export/svg.ts"
Cohesion: 0.12
Nodes (29): contourData(), dataUrl(), escapeXml(), exportSvg(), exportSvgOutlines(), fileOf(), known, n() (+21 more)

### Community 37 - "storage.test.ts"
Cohesion: 0.14
Nodes (30): closeChannel(), TabMessage, tellOtherTabs(), closeDatabase(), deleteDatabase(), done(), openDatabase(), StorageFull (+22 more)

### Community 38 - "Print.tsx"
Cohesion: 0.10
Nodes (35): Board, count(), Grid, gridOn(), inkBoxes(), inkedCells(), DEFAULT_PRINT, paperById() (+27 more)

### Community 39 - "panels/Drive.tsx"
Cohesion: 0.09
Nodes (39): Turn, DEFAULT_PACE, STRAIN_STEP_MM, setTurn(), Choice, SPEED_COLORS, Drive(), Legend() (+31 more)

### Community 40 - "Library.tsx"
Cohesion: 0.22
Nodes (9): Item, SPAN_HINT, SPAN_NAME, MARKER_PRESETS, Entry, group(), parts(), PATTERNS (+1 more)

### Community 41 - "track.ts"
Cohesion: 0.10
Nodes (32): ResolvedPath, wrapAngle(), drawRobot(), scaleFor(), startPageLine(), aim(), heights(), isParked() (+24 more)

### Community 42 - "nodes.ts"
Cohesion: 0.12
Nodes (39): Stretch, ElementOf, HexColor, InkColor, Piece, Segment, outlineOf(), SceneOptions (+31 more)

### Community 43 - "store.ts"
Cohesion: 0.08
Nodes (45): commit(), History, redo(), startHistory(), Step, undo(), AlignGuide, SnapKind (+37 more)

### Community 44 - "add"
Cohesion: 0.19
Nodes (8): Turtle, snapDirection(), Bend, Connection, connections(), sweepTo(), add(), fromAngle()

### Community 45 - "units.ts"
Cohesion: 0.11
Nodes (46): Bounds, cellArea(), cellName(), block(), FAINT, INK, MUTED, rectangle() (+38 more)

### Community 46 - "buildScene"
Cohesion: 0.24
Nodes (12): pdfOf(), differences(), outlines(), areaOf(), brightnessOf(), Polygon, scan(), wound() (+4 more)

### Community 47 - "tools/place.ts"
Cohesion: 0.11
Nodes (44): Fragment, IdSet, LineEnd, Id, cache, endsOf(), Fit, fitEnds() (+36 more)

### Community 48 - "templates/index.ts"
Cohesion: 0.17
Nodes (11): PathElement, Corner, Draft, gauntlet(), ownRules(), rescue(), desk(), eight() (+3 more)

### Community 49 - "currentDoc"
Cohesion: 0.14
Nodes (37): changeElement(), changeElements(), elementById(), releaseToBoard(), withAnchor(), flipAbout(), scaleAbout(), beginGuide() (+29 more)

### Community 50 - "check.ts"
Cohesion: 0.17
Nodes (12): BendInfo, CLEARANCE_ERROR_MM, MAX_REACH_MM, RouteTurn, CheckContext, EPS, Measure, Outcome (+4 more)

### Community 51 - "draft.ts"
Cohesion: 0.25
Nodes (9): markerPreset, PROP_PRESETS, PropPreset, MarkerElement, MarkerKind, Placement, PropElement, PropKind (+1 more)

### Community 52 - "useStudio"
Cohesion: 0.12
Nodes (34): frameAt(), allFindings(), Board, Robot(), Route(), Speeds(), TURN_PATH, useCurrent() (+26 more)

### Community 53 - "rules/types.ts"
Cohesion: 0.16
Nodes (15): RuleSelection, GENERAL, PROFILES, IUBAT, RCJ_LINE, base, ROBOTCHALLENGE, ROBOTCHALLENGE_ENHANCED (+7 more)

### Community 54 - "rules/report.ts"
Cohesion: 0.29
Nodes (12): brokenLimit(), describeLimit(), rangeOf(), show(), findProfile(), group(), grouped, problemsOf() (+4 more)

### Community 55 - "clearance.ts"
Cohesion: 0.12
Nodes (27): apartOn(), Approach, cellKey(), Cells, closeApproaches(), EdgeGap, edgeGaps(), junctionStops() (+19 more)

### Community 56 - "analysis.ts"
Cohesion: 0.26
Nodes (10): DriveResult, Answer, Request, analyse(), AnalysisState, checks, drives, Line (+2 more)

### Community 57 - "make.ts"
Cohesion: 0.20
Nodes (19): ComponentDef, build(), buildOwn(), frame(), made, Preview, previewOf(), LAYER (+11 more)

### Community 58 - "pen.ts"
Cohesion: 0.11
Nodes (39): makeLine(), calculate(), formatAngle(), parseLength(), parseNumber(), Calibrate(), Connect(), ExactPiece() (+31 more)

### Community 59 - "junctions.ts"
Cohesion: 0.33
Nodes (7): onTheTrack(), CrossingInfo, crossingsOf(), elementsAt(), perCrossing(), smallestAngle(), GraphNode

### Community 60 - "newId"
Cohesion: 0.20
Nodes (21): createDocument(), newId(), newTrackFor(), StorageUnavailable, bringLastChanges(), dropLastChange(), keepLastChange(), read() (+13 more)

### Community 61 - "document/types.ts"
Cohesion: 0.18
Nodes (12): ComponentElement, DimensionElement, ElementBase, ElementType, ImageElement, LineDefaults, MarkerLook, PathAnchor (+4 more)

### Community 62 - "Design: the account-free, local-first rebuild"
Cohesion: 0.12
Nodes (17): 10. Robot, 11. Print and files, 12. Privacy and security, 13. The studio, 14. The public site, 15. Testing, 16. What this removes, and what it does not touch, 17. Calls made while designing (+9 more)

### Community 63 - "robot/drive.ts"
Cohesion: 0.12
Nodes (17): CoursePoint, BrightnessMap, Course, drive(), DriveFrame, DriveOptions, findLine(), Floor (+9 more)

### Community 64 - "Studio.tsx"
Cohesion: 0.09
Nodes (17): OptionsBar(), CheckChip(), MENUS, SAVE_TEXT, SaveNotice(), Title(), TopBar(), DialogId (+9 more)

### Community 65 - "How TrackForge is built"
Cohesion: 0.14
Nodes (14): Conventions, Folders, From the mouse to the disk, How to add …, How TrackForge is built, Nothing from outside is trusted, Rules are data, Tests (+6 more)

### Community 66 - "dxf.ts"
Cohesion: 0.14
Nodes (20): ascii(), cutLayer(), DxfFile, exportDxf(), exportDxfOutlines(), LayerName, LAYERS, n() (+12 more)

### Community 67 - "Share.tsx"
Cohesion: 0.22
Nodes (14): parseDocumentText(), ParseResult, copyText(), tell(), canShare(), fromBase64Url(), hasSharedTrack(), readSharedTrack() (+6 more)

### Community 68 - "Checks.tsx"
Cohesion: 0.18
Nodes (12): applyAll(), canFix(), Problem, STATUS_TEXT, Severity, toUnit(), ICON, NAME (+4 more)

### Community 69 - "fix.ts"
Cohesion: 0.35
Nodes (10): addElements(), anchorAt(), addCornerMarkers(), addMarker(), applyFix(), elementLayer(), FIX_LABEL, setWidth() (+2 more)

### Community 70 - "catalog.ts"
Cohesion: 0.11
Nodes (18): byKind, CATALOG, ComponentGroup, CORNER, fromEntry(), LEAD, Params, ParamSpec (+10 more)

### Community 71 - "geometry/bounds.ts"
Cohesion: 0.19
Nodes (5): EMPTY, expand(), height(), isEmpty(), width()

### Community 72 - "corpus/tracks.ts"
Cohesion: 0.17
Nodes (14): RouteStatus, along(), Corner, eight(), EIGHT_BOX, EXAMPLES, finish(), gate() (+6 more)

### Community 73 - "tiles.tsx"
Cohesion: 0.19
Nodes (18): atOf(), canvasElement(), isOverCanvas(), NEAR_PX, Source, SceneView, toWorld(), Points() (+10 more)

### Community 75 - "ink.ts"
Cohesion: 0.20
Nodes (11): DEFAULT_BAND_MM, DEFAULT_DASH, SpanElement, SpanKind, cache, compute(), dashesAlong(), dashesIn() (+3 more)

### Community 76 - "architecture.test.ts"
Cohesion: 0.24
Nodes (7): CODE, Import, imports, importsOf(), MAY_USE, resolve(), textOf

### Community 77 - "Rules.tsx"
Cohesion: 0.18
Nodes (12): Check, LimitField, CHECKS, JUNCTION_CHECKS, LINE_CHECKS, Limit, checkOf(), FIELD (+4 more)

### Community 78 - "Report.astro"
Cohesion: 0.25
Nodes (6): ROBOTRACE, judge, measured, open, problems, report

### Community 79 - "TrackForge: briefing for agents"
Cohesion: 0.25
Nodes (8): 1. What this is, 2. Rules that no test can check, 3. Running it, 4. When something is done, 5. Open points, 6. The knowledge graph, 7. Astro, TrackForge: briefing for agents

### Community 80 - "TrackForge"
Cohesion: 0.25
Nodes (8): For developers, Licence, Privacy and security, Put it on the web, Run it on your computer, TrackForge, What it does, What to know before you rely on it

### Community 81 - "state/parts.ts"
Cohesion: 0.18
Nodes (15): LengthUnit, box, onOtherTabs(), DEFAULT_SETTINGS, loadSettings(), saveSettings(), Settings, OwnTile (+7 more)

### Community 82 - "pictures.mjs"
Cohesion: 0.39
Nodes (6): file(), icon(), preview(), studio(), studios(), wanted

### Community 83 - "worker.js"
Cohesion: 0.60
Nodes (3): networkFirst(), stored(), storeFirst()

### Community 85 - "4. Approaches considered"
Cohesion: 0.50
Nodes (4): 4.1 Where user data lives, 4.2 What draws the canvas, 4.3 How geometry is stored, 4. Approaches considered

### Community 86 - "vercel.json"
Cohesion: 0.50
Nodes (3): framework, headers, $schema

### Community 98 - "messages.ts"
Cohesion: 0.60
Nodes (4): dismiss(), Message, useMessages, Toasts()

### Community 99 - "cleanParams"
Cohesion: 0.67
Nodes (3): cleanParams(), build(), element()

## Knowledge Gaps
- **345 isolated node(s):** `name`, `type`, `version`, `private`, `description` (+340 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `TrackDocument` connect `TrackDocument` to `browser.ts`, `site/facts.ts`, `points.ts`, `support/build.ts`, `Layers.tsx`, `path.ts`, `paths.ts`, `commands/files.ts`, `select.ts`, `Vec`, `import.test.ts`, `parse.ts`, `output.ts`, `list.ts`, `document.test.ts`, `hostile.test.ts`, `export/svg.ts`, `storage.test.ts`, `Print.tsx`, `track.ts`, `nodes.ts`, `store.ts`, `units.ts`, `tools/place.ts`, `templates/index.ts`, `currentDoc`, `check.ts`, `draft.ts`, `useStudio`, `rules/report.ts`, `clearance.ts`, `analysis.ts`, `make.ts`, `pen.ts`, `newId`, `document/types.ts`, `robot/drive.ts`, `dxf.ts`, `Share.tsx`, `fix.ts`, `catalog.ts`, `corpus/tracks.ts`, `ink.ts`, `Report.astro`, `state/parts.ts`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Why does `Vec` connect `Vec` to `points.ts`, `Input`, `vec.ts`, `path.ts`, `paths.ts`, `commands/files.ts`, `select.ts`, `import.test.ts`, `pdf/index.ts`, `TrackDocument`, `document.test.ts`, `panels/Drive.tsx`, `track.ts`, `nodes.ts`, `store.ts`, `add`, `units.ts`, `buildScene`, `tools/place.ts`, `currentDoc`, `check.ts`, `useStudio`, `rules/types.ts`, `clearance.ts`, `analysis.ts`, `pen.ts`, `junctions.ts`, `document/types.ts`, `robot/drive.ts`, `dxf.ts`, `fix.ts`, `catalog.ts`, `geometry/bounds.ts`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **Why does `useStudio` connect `useStudio` to `Palette.tsx`, `points.ts`, `Input`, `Layers.tsx`, `table.ts`, `select.ts`, `fields.tsx`, `Print.tsx`, `panels/Drive.tsx`, `Library.tsx`, `store.ts`, `rules/report.ts`, `analysis.ts`, `pen.ts`, `newId`, `Studio.tsx`, `Checks.tsx`, `tiles.tsx`, `state/parts.ts`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **What connects `name`, `type`, `version` to the rest of the system?**
  _345 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `browser.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06548638873024938 - nodes in this community are weakly interconnected._
- **Should `site/facts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06753006475485661 - nodes in this community are weakly interconnected._
- **Should `Palette.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08888888888888889 - nodes in this community are weakly interconnected._