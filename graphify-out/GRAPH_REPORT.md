# Graph Report - LFR Track  (2026-12-28)

## Corpus Check
- 311 files · ~243,081 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2424 nodes · 10839 edges · 97 communities (85 shown, 12 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.7)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `69e10a4a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- First Implementation Priority List
- browser.ts
- Page.astro
- Several.tsx
- package.json
- Server-Side Authorization
- Versioned Semantic Design Document
- currentDoc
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
- Checks.tsx
- path.ts
- Vec
- document.test.ts
- pointAtS
- commands/files.ts
- tools/index.ts
- vec.ts
- fields.tsx
- import.test.ts
- parse.ts
- say
- pdf/index.ts
- paths.ts
- list.ts
- table.ts
- print/report.ts
- export/svg.ts
- storage.test.ts
- export.test.ts
- useStudio
- presets.ts
- track.ts
- scene/build.ts
- store.ts
- points.ts
- tiles.ts
- buildScene
- select.ts
- templates/index.ts
- arrange.ts
- topology/route.ts
- document/types.ts
- tools/connect.ts
- rules/types.ts
- rules/report.ts
- poseOf
- analysis.ts
- make.ts
- OptionsBar.tsx
- graph.ts
- autosave.ts
- dist
- Design: the account-free, local-first rebuild
- robot/drive.ts
- Studio.tsx
- How TrackForge is built
- exportDxfOutlines
- site/files.ts
- ImageAsset
- fix.ts
- toRad
- geometry/bounds.ts
- TrackDocument
- text.ts
- create.ts
- clearance.ts
- architecture.test.ts
- layout.ts
- StudioPicture.astro
- TrackForge: briefing for agents
- TrackForge
- pictures.mjs
- worker.js
- 4. Approaches considered
- vercel.json
- headers.test.ts
- Design Tokens and Component Library
- No Fake Implementation Rule
- Row Level Security On Every Table
- TrackForge (product)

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
- `drawing()` --calls--> `factsOf()`  [EXTRACTED]
  tests/e2e/files.e2e.ts → src/core/analysis/facts.ts
- `component()` --calls--> `cleanParams()`  [EXTRACTED]
  tests/support/build.ts → src/core/components/catalog.ts
- `board()` --calls--> `createDocument()`  [EXTRACTED]
  tests/support/build.ts → src/core/document/create.ts
- `saved()` --calls--> `parseDocument()`  [EXTRACTED]
  tests/e2e/browser.ts → src/core/document/parse.ts
- `open()` --calls--> `parseDocument()`  [EXTRACTED]
  tests/hostile.test.ts → src/core/document/parse.ts

## Import Cycles
- None detected.

## Communities (97 total, 12 thin omitted)

### Community 0 - "First Implementation Priority List"
Cohesion: 0.50
Nodes (4): First Implementation Priority List, Measurement Tool, Node Editor, Pen Tool (Bezier)

### Community 1 - "browser.ts"
Cohesion: 0.06
Nodes (75): writeDocument(), findTemplate(), Board, boardOf(), by(), choose(), chooseFile(), click() (+67 more)

### Community 2 - "Page.astro"
Cohesion: 0.17
Nodes (6): FOOTER, Link, NAV, SITE, here, Mark()

### Community 3 - "Several.tsx"
Cohesion: 0.08
Nodes (45): CONTENTS, isMac(), isTyping(), keyOf(), NAMES, showKeys(), GROUPS, KeyGroup (+37 more)

### Community 4 - "package.json"
Cohesion: 0.04
Nodes (47): @astrojs/check, @astrojs/react, @astrojs/sitemap, fake-indexeddb, @fontsource-variable/archivo, @fontsource-variable/jetbrains-mono, dependencies, astro (+39 more)

### Community 6 - "Versioned Semantic Design Document"
Cohesion: 0.40
Nodes (6): Robotics Track Component Library, Domain-Intelligent Track Model, Real-World Scale System, Versioned Semantic Design Document, Editable Template System, Track Validation Engine

### Community 7 - "currentDoc"
Cohesion: 0.12
Nodes (47): moveNodes(), nodeIndex(), patchNode(), removeNodes(), roundCorners(), sharpenNode(), removeSelection(), setFlag() (+39 more)

### Community 8 - "compilerOptions"
Cohesion: 0.10
Nodes (19): astro.config.mjs, astro/tsconfigs/strict, .astro/types.d.ts, dist, node_modules, src/**/*, tests/**/*, vitest.config.ts (+11 more)

### Community 12 - "Document Model / Renderer / Exporter Separation"
Cohesion: 0.67
Nodes (3): Multi-Format Export System, Document Model / Renderer / Exporter Separation, Webots Simulation Export

### Community 13 - "Input"
Cohesion: 0.22
Nodes (5): Canvas(), Input, atOf(), At, Drag

### Community 17 - "support/build.ts"
Cohesion: 0.14
Nodes (41): lineDoc(), addElements(), course(), anchorAt(), findPath(), ZoneElement, hitAt(), settings (+33 more)

### Community 18 - "build.mjs"
Cohesion: 0.48
Nodes (4): address(), filesToStore(), LEAVE_OUT, offline()

### Community 19 - "Checks.tsx"
Cohesion: 0.06
Nodes (43): PAPERS, Problem, profileOf(), Severity, Command, Board(), NAME, Side (+35 more)

### Community 20 - "path.ts"
Cohesion: 0.12
Nodes (45): verticesOf(), turned(), cache, cut(), EMPTY_PATH, flattenPath(), flattenSegments(), PathNode (+37 more)

### Community 21 - "Vec"
Cohesion: 0.09
Nodes (33): LineEnd, FreeEnd, AlignGuide, Axis, MovingThing, nearestAxis(), NOTHING, Snap (+25 more)

### Community 22 - "document.test.ts"
Cohesion: 0.28
Nodes (19): elementById(), closeLine(), connectLines(), convertToLines(), joinLines(), pathElement(), reattach(), rehome() (+11 more)

### Community 23 - "pointAtS"
Cohesion: 0.09
Nodes (33): BendInfo, CLEARANCE_ERROR_MM, bendChanges(), cache, Stretch, stretchesOf(), AnchorPoint, resolveAnchor() (+25 more)

### Community 24 - "commands/files.ts"
Cohesion: 0.10
Nodes (37): createDocument(), newId(), open(), addDrawing(), error(), following(), MOST_BYTES, Opened (+29 more)

### Community 25 - "tools/index.ts"
Cohesion: 0.08
Nodes (47): Item, itemName(), SPAN_NAME, isOverCanvas(), commandOf(), toolCommand(), KeepPart(), suggestion() (+39 more)

### Community 26 - "vec.ts"
Cohesion: 0.08
Nodes (48): Preview, HexColor, Id, Hit, LayerName, LAYERS, partsInside(), areaOf() (+40 more)

### Community 27 - "fields.tsx"
Cohesion: 0.15
Nodes (30): ALIGNS, Area(), AreaSize(), CAPS, Dashes(), Dimension(), FIELDS, Ink() (+22 more)

### Community 28 - "import.test.ts"
Cohesion: 0.11
Nodes (48): arcToCubics(), cubic(), line(), mapSeg(), splitSeg(), Affine, applyAffine(), compose() (+40 more)

### Community 29 - "parse.ts"
Cohesion: 0.11
Nodes (37): ID_PATTERN, migrate(), Raw, STEPS, assets(), Bad, board(), color() (+29 more)

### Community 30 - "say"
Cohesion: 0.10
Nodes (36): LIMITS, ParseResult, exportCsv(), copyText(), download(), fileName(), tell(), canShare() (+28 more)

### Community 31 - "pdf/index.ts"
Cohesion: 0.14
Nodes (25): bytesOf(), deflate(), PdfFile, imageOf(), pagesToPdf(), PdfResult, prepare(), rectangle() (+17 more)

### Community 32 - "paths.ts"
Cohesion: 0.13
Nodes (28): cache, findBends(), cornerRadius(), estimateSpeed(), SpeedEstimate, factsOf(), TrackFacts, cache (+20 more)

### Community 33 - "list.ts"
Cohesion: 0.13
Nodes (35): pickFiles(), Amount, isBackup(), TrackInfo, Card(), leave(), addFiles(), bin() (+27 more)

### Community 34 - "table.ts"
Cohesion: 0.10
Nodes (41): boundsOfAll(), textRoom(), alignElements(), Alignment, attachedTo(), centreContent(), changeElements(), copyElements() (+33 more)

### Community 35 - "print/report.ts"
Cohesion: 0.26
Nodes (11): rule(), WordOptions, words(), Flow, OUTCOME, place(), problemRow(), reportPages() (+3 more)

### Community 36 - "export/svg.ts"
Cohesion: 0.21
Nodes (19): contourData(), dataUrl(), escapeXml(), exportSvg(), exportSvgOutlines(), fileOf(), known, n() (+11 more)

### Community 37 - "storage.test.ts"
Cohesion: 0.09
Nodes (52): asCopy(), Backup, makeBackup(), restoreBackup(), closeChannel(), onOtherTabs(), TabMessage, tellOtherTabs() (+44 more)

### Community 38 - "export.test.ts"
Cohesion: 0.10
Nodes (27): pdfOf(), count(), gridOn(), inkedCells(), DEFAULT_PRINT, paperById(), PaperSize, PRINT_LIMITS (+19 more)

### Community 39 - "useStudio"
Cohesion: 0.08
Nodes (58): Turn, frameAt(), Choice, Board, Junction(), Robot(), Route(), SPEED_COLORS (+50 more)

### Community 40 - "presets.ts"
Cohesion: 0.33
Nodes (5): DEFAULT_BAND_MM, DEFAULT_DASH, MARKER_PRESETS, PROP_PRESETS, PropPreset

### Community 41 - "track.ts"
Cohesion: 0.10
Nodes (36): ResolvedPath, wrapAngle(), add(), drawRobot(), drawTrack(), paint(), paintNotes(), scaleFor() (+28 more)

### Community 42 - "scene/build.ts"
Cohesion: 0.22
Nodes (19): InkColor, outlineOf(), SceneOptions, centred(), dimensionNodes(), inkColor(), labelSize(), markerNodes() (+11 more)

### Community 43 - "store.ts"
Cohesion: 0.08
Nodes (41): commit(), History, redo(), startHistory(), Step, undo(), LengthUnit, Settings (+33 more)

### Community 44 - "points.ts"
Cohesion: 0.10
Nodes (51): refine(), courseOf(), curvatureOf(), along(), Bend, Connection, connections(), sweepTo() (+43 more)

### Community 45 - "tiles.ts"
Cohesion: 0.26
Nodes (21): cellArea(), cellName(), block(), FAINT, INK, MUTED, rectangle(), rules() (+13 more)

### Community 46 - "buildScene"
Cohesion: 0.35
Nodes (10): luminance(), area(), differences(), outlines(), brightnessOf(), scan(), floorOf(), buildScene() (+2 more)

### Community 47 - "select.ts"
Cohesion: 0.10
Nodes (51): anchorOf(), changeElement(), pasteFragment(), releaseToBoard(), resizeBoard(), transformElement(), transformElements(), cache (+43 more)

### Community 48 - "templates/index.ts"
Cohesion: 0.16
Nodes (10): Corner, Draft, gauntlet(), ownRules(), rescue(), desk(), eight(), oval() (+2 more)

### Community 49 - "arrange.ts"
Cohesion: 0.11
Nodes (34): boundsOf(), IdSet, kindName(), isPickable(), flipAbout(), canvasElement(), applyTo(), backOut() (+26 more)

### Community 50 - "topology/route.ts"
Cohesion: 0.17
Nodes (20): RouteTurn, Arm, edgeAt(), cache, compute(), Decision, directed(), distancesToFinish() (+12 more)

### Community 51 - "document/types.ts"
Cohesion: 0.14
Nodes (21): ComponentElement, DimensionElement, ElementBase, ElementOf, ImageElement, LineDefaults, MarkerElement, MarkerKind (+13 more)

### Community 52 - "tools/connect.ts"
Cohesion: 0.19
Nodes (9): makeLine(), connected(), endNear(), nextChoice(), refreshConnection(), same(), show(), ToolInfo (+1 more)

### Community 53 - "rules/types.ts"
Cohesion: 0.13
Nodes (18): RuleSelection, GENERAL, PROFILES, IUBAT, RCJ_LINE, base, ROBOTCHALLENGE, ROBOTCHALLENGE_ENHANCED (+10 more)

### Community 54 - "rules/report.ts"
Cohesion: 0.11
Nodes (28): brokenLimit(), Check, CheckContext, describeLimit(), EPS, LimitField, onTheTrack(), Outcome (+20 more)

### Community 55 - "poseOf"
Cohesion: 0.16
Nodes (21): edgeGaps(), contrast(), isVisible(), poseOf(), mm(), perProp(), props(), straightAfter() (+13 more)

### Community 56 - "analysis.ts"
Cohesion: 0.26
Nodes (10): DriveResult, Answer, Request, analyse(), AnalysisState, checks, drives, Line (+2 more)

### Community 57 - "make.ts"
Cohesion: 0.15
Nodes (23): cleanParams(), ComponentDef, build(), element(), build(), buildOwn(), frame(), made (+15 more)

### Community 58 - "OptionsBar.tsx"
Cohesion: 0.08
Nodes (53): nameOf(), calculate(), countOf(), DECIMALS, formatDistance(), formatLength(), parseLength(), parseNumber() (+45 more)

### Community 59 - "graph.ts"
Cohesion: 0.13
Nodes (19): AIM, straightRun(), CLEARANCE_STEP_MM, CLUSTER_MM, CORNER_DEG, EPSILON_MM, JOIN_MM, toDeg() (+11 more)

### Community 60 - "autosave.ts"
Cohesion: 0.14
Nodes (27): thumbnail(), box, StorageUnavailable, bringLastChanges(), dropLastChange(), keepLastChange(), read(), DEFAULT_SETTINGS (+19 more)

### Community 61 - "dist"
Cohesion: 0.32
Nodes (14): arcThrough(), bulgeOf(), angleBetween(), dist(), tidy(), tidyVec(), cornerOf(), merge() (+6 more)

### Community 62 - "Design: the account-free, local-first rebuild"
Cohesion: 0.12
Nodes (17): 10. Robot, 11. Print and files, 12. Privacy and security, 13. The studio, 14. The public site, 15. Testing, 16. What this removes, and what it does not touch, 17. Calls made while designing (+9 more)

### Community 63 - "robot/drive.ts"
Cohesion: 0.06
Nodes (36): CoursePoint, BrightnessMap, Course, DEFAULT_PACE, drive(), DriveFrame, DriveOptions, findLine() (+28 more)

### Community 64 - "Studio.tsx"
Cohesion: 0.07
Nodes (40): problemsOf(), changeLayer(), ICON, LayerBlock(), Layers(), moveLayer(), OptionsBar(), CheckChip() (+32 more)

### Community 65 - "How TrackForge is built"
Cohesion: 0.14
Nodes (14): Conventions, Folders, From the mouse to the disk, How to add …, How TrackForge is built, Nothing from outside is trusted, Rules are data, Tests (+6 more)

### Community 66 - "exportDxfOutlines"
Cohesion: 0.30
Nodes (8): ascii(), cutLayer(), DxfFile, exportDxf(), exportDxfOutlines(), n(), numberOf(), printed()

### Community 67 - "site/files.ts"
Cohesion: 0.26
Nodes (10): GET(), getStaticPaths, TYPES, allFiles(), filesOf(), MADE, make(), pdf() (+2 more)

### Community 68 - "ImageAsset"
Cohesion: 0.29
Nodes (10): ImageAsset, PdfOptions, PdfHelpers, chunk(), crc32(), drawTile(), MOST_PIXELS, PngOptions (+2 more)

### Community 69 - "fix.ts"
Cohesion: 0.27
Nodes (12): markerPreset, addCornerMarkers(), addMarker(), applyAll(), applyFix(), canFix(), elementLayer(), FIX_LABEL (+4 more)

### Community 70 - "toRad"
Cohesion: 0.06
Nodes (50): byKind, CATALOG, ComponentGroup, CORNER, fromEntry(), LEAD, Params, ParamSpec (+42 more)

### Community 71 - "geometry/bounds.ts"
Cohesion: 0.16
Nodes (9): Bounds, EMPTY, expand(), height(), isEmpty(), width(), Page, View (+1 more)

### Community 72 - "TrackDocument"
Cohesion: 0.19
Nodes (11): TrackDocument, along(), Corner, EIGHT_BOX, Example, EXAMPLES, finish(), gate() (+3 more)

### Community 73 - "text.ts"
Cohesion: 0.15
Nodes (14): BOLD, LINE_HEIGHT, lineWidth(), OTHERS, REGULAR, TEXT_FONT, textWidth(), widthOf() (+6 more)

### Community 74 - "create.ts"
Cohesion: 0.25
Nodes (7): BOARD_PRESETS, BoardPreset, DEFAULT_LAYERS, LAYER, FORMAT, Layer, DEFAULT_ROBOT

### Community 75 - "clearance.ts"
Cohesion: 0.09
Nodes (34): apartOn(), Approach, cellKey(), Cells, closeApproaches(), EdgeGap, junctionStops(), MAX_REACH_MM (+26 more)

### Community 76 - "architecture.test.ts"
Cohesion: 0.24
Nodes (7): CODE, Import, imports, importsOf(), MAY_USE, resolve(), textOf

### Community 77 - "layout.ts"
Cohesion: 0.57
Nodes (6): is(), isNarrow(), isPhone(), isTouch(), onWidthChange(), startLayout()

### Community 78 - "StudioPicture.astro"
Cohesion: 0.33
Nodes (3): dark(), looks, widths

### Community 79 - "TrackForge: briefing for agents"
Cohesion: 0.25
Nodes (8): 1. What this is, 2. Rules that no test can check, 3. Running it, 4. When something is done, 5. Open points, 6. The knowledge graph, 7. Astro, TrackForge: briefing for agents

### Community 80 - "TrackForge"
Cohesion: 0.25
Nodes (8): For developers, Licence, Privacy and security, Put it on the web, Run it on your computer, TrackForge, What it does, What to know before you rely on it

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

## Knowledge Gaps
- **350 isolated node(s):** `name`, `type`, `version`, `private`, `description` (+345 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `TrackDocument` connect `TrackDocument` to `browser.ts`, `currentDoc`, `support/build.ts`, `Checks.tsx`, `Vec`, `document.test.ts`, `pointAtS`, `commands/files.ts`, `tools/index.ts`, `vec.ts`, `import.test.ts`, `parse.ts`, `say`, `paths.ts`, `table.ts`, `print/report.ts`, `export/svg.ts`, `storage.test.ts`, `export.test.ts`, `useStudio`, `track.ts`, `scene/build.ts`, `store.ts`, `points.ts`, `tiles.ts`, `buildScene`, `select.ts`, `templates/index.ts`, `arrange.ts`, `topology/route.ts`, `document/types.ts`, `tools/connect.ts`, `rules/types.ts`, `rules/report.ts`, `poseOf`, `analysis.ts`, `make.ts`, `graph.ts`, `autosave.ts`, `robot/drive.ts`, `Studio.tsx`, `site/files.ts`, `fix.ts`, `toRad`, `geometry/bounds.ts`, `create.ts`, `clearance.ts`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Why does `Vec` connect `Vec` to `Input`, `path.ts`, `pointAtS`, `commands/files.ts`, `vec.ts`, `import.test.ts`, `pdf/index.ts`, `paths.ts`, `table.ts`, `print/report.ts`, `useStudio`, `track.ts`, `scene/build.ts`, `store.ts`, `points.ts`, `tiles.ts`, `select.ts`, `arrange.ts`, `topology/route.ts`, `document/types.ts`, `rules/types.ts`, `rules/report.ts`, `poseOf`, `analysis.ts`, `graph.ts`, `dist`, `robot/drive.ts`, `fix.ts`, `toRad`, `geometry/bounds.ts`, `clearance.ts`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **Why does `buildScene()` connect `buildScene` to `browser.ts`, `support/build.ts`, `Checks.tsx`, `vec.ts`, `say`, `paths.ts`, `export/svg.ts`, `export.test.ts`, `useStudio`, `track.ts`, `scene/build.ts`, `store.ts`, `poseOf`, `make.ts`, `OptionsBar.tsx`, `autosave.ts`, `robot/drive.ts`, `exportDxfOutlines`, `site/files.ts`, `toRad`, `clearance.ts`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **What connects `name`, `type`, `version` to the rest of the system?**
  _350 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `browser.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06076986076986077 - nodes in this community are weakly interconnected._
- **Should `Several.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07617051013277429 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.041666666666666664 - nodes in this community are weakly interconnected._