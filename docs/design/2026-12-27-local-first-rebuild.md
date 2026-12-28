# Design: the account-free, local-first rebuild

- **Date:** 27 December 2026
- **Status:** accepted and built
- **Replaces:** the Supabase, Fabric and Stripe version of TrackForge
- **Inputs:** `LFR_Track.md` (the 192-requirement specification), the external deep audit
  (`LFR-001` to `LFR-028`), and two real competition mats supplied as references

This file records *why* the application is shaped the way it is.
[`docs/ARCHITECTURE.md`](../ARCHITECTURE.md) describes *how* the code is laid out today.

---

## 1. Intent

People who organise line-follower competitions draw their tracks in Adobe Illustrator. Illustrator
does not know what a track is. It cannot say that a bend is too tight for the rulebook, that a line
ends 3 mm short of the one it should join, or that the printed mat will come out at 97 %.

TrackForge is the tool for that job: draw a competition track quickly, know that it is right, and
print it at true size.

Success means an organiser can rebuild either reference mat (the UIU CSE Fest style gauntlet with
sawteeth, humps, dashes and a split diamond, or the Uttara University style mat with an inverted
section and a dashed gap) without opening Illustrator, and send the file to a print shop.

## 2. Goals, non-goals, anti-goals

**Goals**

1. One precise document in millimetres. Everything on screen, on paper and in a file comes from it.
2. Drawing tools shaped for tracks: rounded corners with a real radius, exact arcs, gaps, dashes,
   inverted sections, junctions, bridges, start and finish.
3. Answers about the track: length, tightest bend, crossings, dead ends, rulebook limits, and whether
   a given robot can drive it.
4. Print and files that hold their scale.
5. No account, no server, no tracking. A user's work stays on the user's machine.
6. A codebase where each module has one job and can be read on its own.

**Non-goals for this version:** accounts, cloud sync, real-time collaboration, payments, a community
gallery, AI generation, Webots export.

**Anti-goals** (failures even if the code works)

- A button that does nothing, or a message that claims something that did not happen.
- Calling a design "compliant" without naming the rulebook, its edition and what could not be checked.
- A number shown without a unit, or shown more precisely than it is known.
- Any request to a third party while someone is using the site.

## 3. Constraints

- Static hosting only. There is no server to hold data, so there is no server to leak it.
- The specification stands, except for the parts the account-free decision replaces: authentication,
  roles, admin, billing, teams, public profiles and the database.
- Two display fonts at most (§123). Emerald and cyan are accents and never dominate (§46). The site
  must not look like a generic AI product page (§151).
- Works offline after the first visit, with a keyboard, and at 390 px wide.

## 4. Approaches considered

### 4.1 Where user data lives

| Option | For | Against |
|---|---|---|
| **A. The browser only (chosen)** | Nothing to breach. No sign-up. Works offline. Free to host. | Clearing site data deletes work, so export, backup and version snapshots have to be good. No cross-device sync. |
| B. Anonymous cloud storage behind secret links | Cross-device by link | Still a database of other people's work, still abuse and deletion duties. |
| C. Keep accounts, make them optional | Sync for those who want it | Contradicts the instruction, and keeps the riskiest code. |

Sharing uses a file, or a link that carries the whole track after the `#`. Browsers never send that
part of a URL to a server.

### 4.2 What draws the canvas

| Option | For | Against |
|---|---|---|
| **A. Our own display list, rendered as SVG (chosen)** | The screen, SVG, PDF and PNG share one description, so they cannot disagree. Sharp at any zoom. Small. | We write selection, handles and snapping ourselves. |
| B. Keep Fabric as an adapter | Handles come free | Fabric wants to own position, scale and rotation. The audit traced several measurement bugs to translating between its transforms and real geometry. |
| C. Konva or tldraw | Mature interaction | Same ownership problem, larger bundle, and neither has fillets, exact arcs or millimetres. |

### 4.3 How geometry is stored

| Option | For | Against |
|---|---|---|
| **A. World millimetres in every node, no transforms (chosen)** | Moving a path moves its nodes. There is no matrix to misread, so what is measured is what is drawn. | Rotating rewrites coordinates (cheap at this size). |
| B. Local geometry plus a transform per object | Familiar from graphics tools | Every consumer must apply every matrix in the right order. This is audit item 0.2. |

Curves are stored as **lines, circular arcs and cubic Béziers**. A corner may carry a **fillet
radius**. Arcs and fillets are analytic, so "R 150" means 150 mm and is not an estimate from sampled
points (audit 0.3).

## 5. Shape of the system

```
                         ┌──────────────── core/ (pure TypeScript, no DOM) ───────────────┐
 studio/ (React editor) ─┤ document → geometry → topology → analysis → rules              │
 pages/  (Astro site)   ─┤     └────→ scene (display list) ─→ svg · pdf · dxf · csv        │
                         │     └────→ robot (speed profile, test drive) · print plan       │
                         └────────────────────────────────────────────────────────────────┘
 storage/ (IndexedDB, files, share links) ── the only module that touches user data at rest
```

**Dependency rule:** `core/` imports nothing outside `core/`. A test enforces it. That is what lets
the same code run in the editor, in a worker, in the static site build and in the test runner.

## 6. The document

`TrackDocument` is a versioned JSON object. Lengths are millimetres, angles are degrees, `x` grows to
the right and `y` grows down, with the origin at the top-left corner of the board.

| Element | What it is |
|---|---|
| `path` | A line the robot can follow. Nodes, optional handles, arc bulges and corner radii. |
| `component` | A parametric shape (T-junction, split diamond, spiral, oval, …). Stores its parameters, so they stay editable. Can be converted to paths. |
| `span` | A stretch of a path that differs from the rest: a gap, dashes, an inverted section, another width. |
| `marker` | Start, finish, checkpoint, turn marker, corner marker, direction arrow. |
| `zone` | An area: a dark block that flips the line to white, a coloured region. |
| `prop` | A physical object on the mat: obstacle, bridge, ramp, seesaw, speed bump. |
| `text`, `image`, `dimension` | Artwork and annotation. |

Spans and markers are **attached to the line**, not placed near it. An attachment is
`{ pathId, nodeId, f }`: the node that starts a segment and the fraction along it. Editing one end of a
track does not slide a gap at the other end, and a marker cannot silently drift off the line
(audit 0.6).

## 7. Tolerances

One file, `core/geometry/tolerance.ts`, holds every tolerance, and the interface quotes them.

- Curves are flattened adaptively to **0.02 mm**, never to a fixed number of steps.
- Ends join automatically within **0.5 mm**. A gap wider than that but narrower than the line is
  reported as a near miss, because on paper it looks joined and to a robot it may not be.
- Lengths and radii of lines, arcs and fillets are exact. Bézier curvature is found analytically.

## 8. Topology and route

Paths alone do not say what a robot does. `core/topology` finds every place where lines meet and
classifies it (join, junction, crossing, bridge, near miss, overlap), builds a graph, then walks it
from the start marker. At a crossing the route goes straight on. At a junction it takes the
straightest exit unless the designer chose another. The result says whether the finish can be reached,
how long the route is, and which parts of the mat are dead ends or islands.

## 9. Rules

A profile is **data**: the organiser, the edition, a link, the date it was read, and a list of limits
with clause numbers. The checks are code. A rule can also be marked **not specified**, which the
interface shows as such instead of inventing a number (audit 0.4).

Every finding carries what was measured, the limit, the unit, where it is, and why it matters. A
result is one of *not checked*, *checks passed*, *problems found* or *needs a human*. The product never
says "compliant" or "certified".

Profiles shipped, all read from the published documents on 27 December 2026: Robotrace (NTF),
RoboCupJunior Rescue Line 2026, Robotex Line Following 2026 (standard and enhanced), RobotChallenge
2025 (standard and enhanced), and IUBAT Technocrats V.2 2024. Local events differ a lot, so any
profile can be copied and edited, and the edited copy travels with the track.

## 10. Robot

A robot profile (size, sensor bar, speed, acceleration, grip) drives two separate answers:

- **Speed profile:** the fastest speed the grip allows at each point, giving a best-case lap time.
- **Test drive:** a simulated differential-drive robot reads the *drawn artwork* through a sensor bar
  and steers with a PD controller. It loses the line where a real one plausibly would: at a gap, an
  acute corner, a colour flip.

Both are labelled as models, not predictions.

## 11. Print and files

One planner turns a board and a paper size into pages, for preview and output alike. Tiled output has
overlap, crop and registration marks, page labels, an assembly map and a 100 mm calibration ruler.
Single-sheet output is true size for flex and vinyl printers. Files: `.trackforge` (native, JSON inside),
SVG, PDF, PNG, DXF, CSV and a printable check report.

The PDF writer is our own, about 300 lines. It replaces a dependency that pulled in an HTML
rasteriser and a sanitiser, and it gives us exact page boxes, clipping and pure black ink.

## 12. Privacy and security

| Threat | Answer |
|---|---|
| Our database is breached or misconfigured | There is no database, API, login or cookie. |
| Another site or script reads a user's tracks | Data sits in IndexedDB under the site's own origin. No third-party script, font, image or analytics is ever loaded. |
| Script injection | A strict Content Security Policy: scripts only from this origin, no inline script without a hash, no plugins, no framing, no form targets, no outgoing connections except to the site itself. |
| A hostile project file, SVG or link | Everything imported is parsed as data into a new object that contains only known fields, with limits on size, count and range. Imported SVG is never inserted into the page. |
| An image carrying metadata or something worse | Images are decoded and re-encoded in the browser, which drops metadata, and only PNG, JPEG and WebP are accepted. |
| A decompression bomb in a share link | Inflation stops at a fixed size. |
| Losing work | Autosave with a revision check, a last copy when a page is closed in the middle of a change, version snapshots, a question when two tabs changed the same track, and one-click backup of everything. |
| Someone else using the same computer | "Delete everything" removes all tracks, versions and preferences. The privacy page says plainly that browser storage is not encrypted. |

Supply chain: the runtime dependencies are Astro, React, Zustand and two self-hosted fonts.

## 13. The studio

Menu bar on top, tools on the left, library and layers beside them, the board in the middle with
rulers, properties, checks and the test drive on the right, and a status bar with a hint, the length of
the route, the grid and the zoom. Every action is defined once, in a command table that feeds the menus, the shortcuts,
the command palette and the right-click menu, so none of them can drift apart.

On a phone the board fills the screen and the panels become sheets.

## 14. The public site

The site is black line on a white mat, because that is what the subject looks like. Every track shown
is generated from a real document by the same renderer as the studio, never drawn as decoration.
Pages: home, templates (and one for each of them), guide, rulebooks, my tracks, privacy, terms, what is
new. Pages that existed only to sell a plan or manage an account are gone.

## 15. Testing

- **Unit and property tests** for `core/`, including the audit's 28-fixture corpus.
- **Browser tests** that drive the built site with real pointer and keyboard input.
- **Acceptance:** both reference mats rebuilt as templates, opened in the studio, checked, driven by
  the simulated robot and exported at true size.

## 16. What this removes, and what it does not touch

Removed from the code: Supabase client and migrations, authentication, middleware, API routes, admin,
profiles, pricing, Stripe, Fabric, jsPDF, Tailwind and the Node server adapter.

**Not touched:** the live Supabase project and whatever data it still holds. Deleting it is
irreversible and belongs to its owner.

## 17. Calls made while designing

These were decided without asking. Each can be changed.

1. The name TrackForge stays, and so do the emerald and cyan accents, used sparingly.
2. The old Fabric file format can be opened (paths only). It cannot be written.
3. Tailwind is replaced by plain CSS with tokens. The new interface shares no markup with the old one.
4. Bridges are treated as physical objects: the mat prints the lower line and placement marks, and the
   upper line belongs to the bridge deck.
