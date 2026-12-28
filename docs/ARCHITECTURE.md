# How TrackForge is built

This page is for people who want to read or change the code. *Why* it is shaped this way, and what was
considered instead, is in the [design document](design/2026-12-27-local-first-rebuild.md).

## The idea in one picture

A track is one document: plain data, in millimetres. Everything else is worked out from it, and never
stored beside it.

```
                              ┌─► scene ──────► the board on screen
                              │   (a list of    SVG, PDF, PNG, DXF outlines
                              │    shapes)      thumbnails, library pictures
                              │      │
 mouse, keyboard,             │      └────────► brightness map ─► test drive
 files, links   ─► document ──┤
                              ├─► exact paths ─► lengths, radii, distances ──┐
                              │                                              ├─► checks and repairs
                              └─► network of junctions ─► route ─────────────┘
                                                            └─► speed estimate, route table (CSV)
```

Two things follow from this. What is measured is what is printed, because both come from the same
curves. And a new kind of output never touches the editor: it starts from the document or the scene.

There is no server. The build makes files, a web host serves them, and everything a person does stays
in their browser.

## Folders

| Folder in `src` | Job | May use |
|---|---|---|
| `core` | The track engine. Pure functions, no browser, no packages. | nothing |
| `templates` | Eight finished tracks, written in code. | `core` |
| `storage` | What the browser remembers: tracks, versions, own parts, settings, backups, share links. | `core` |
| `platform` | What needs a browser but no interface: files, pictures, PNG. | `core` |
| `ui` | Buttons, windows, icons and messages, used by the studio and the track list. | – |
| `studio` | The editor. | `core`, `templates`, `storage`, `platform`, `ui`, `config` |
| `tracks` | The page "My tracks". | `core`, `storage`, `platform`, `ui` |
| `site` | Parts of the public pages. | `core`, `templates`, `storage`, `ui`, `config`, `assets` |
| `layouts` | The frame around every page. | `site`, `offline`, `styles`, `config` |
| `pages` | One file for each address. | `core`, `templates`, `studio`, `tracks`, `site`, `layouts`, `config` |
| `offline` | Makes the site work without a connection. | – |
| `config`, `styles`, `assets` | Names and links. Colours and type. Pictures of the studio. | – |

`tests/architecture.test.ts` enforces the last column. Every file starts with a comment that says what
it is for.

## Conventions

- **Lengths are millimetres**, everywhere. Other units exist only in input fields and labels (`core/units.ts`).
- **x grows right, y grows down**, and (0, 0) is the top-left corner of the board.
- **Positive angles turn right**, as seen by a robot driving along. Fields of the document hold degrees,
  calculations use radians.
- **Documents never change.** Every edit returns a new document that shares what stayed the same. That
  makes undo a list of documents, and lets derived data be remembered in `WeakMap`s keyed by the old
  objects.
- **Curves are lines, circular arcs and cubic Béziers.** Lines and arcs are exact. A corner stores its
  radius, so "R 150" means 150 mm.
- **Tolerances live in one file**, `core/geometry/tolerance.ts`. The interface quotes them.
- Imports inside `core` are relative. Everywhere else `@/` stands for `src/`.

## The engine: `src/core`

In the order in which the parts build on each other:

| Part | Question it answers | Start reading at |
|---|---|---|
| `geometry` | What curve is this, how long, how bent, where do two of them meet? | `path.ts`: `resolvePath` turns stored points into exact curves |
| `document` | What is a track made of, and how is it changed? | `types.ts`, then `edit.ts` and `edit-paths.ts` |
| `components` | What does a zigzag with six teeth look like? | `catalog.ts`: every ready-made part, with its numbers |
| `topology` | Where do lines join, cross or almost meet, and which way does a robot go? | `contacts.ts` → `graph.ts` → `route.ts` |
| `analysis` | How long is the route, how tight the tightest bend, how fast could it be driven? | `facts.ts`, `course.ts` |
| `rules` | What does a rulebook ask for, and does the track keep to it? | `types.ts`, `report.ts`, `profiles/` |
| `scene` | What does the track look like? | `nodes.ts` for the list, `build.ts` for how it is made |
| `robot` | Does a simulated robot get round? | `drive.ts` |
| `print` | Which pages does a print need, and what is on them? | `plan.ts` |
| `export` | How is it written as SVG, PDF, DXF or CSV? | `svg.ts`, `pdf/index.ts`, `dxf.ts`, `outline.ts` |
| `import` | What is in this file from somewhere else? | `index.ts` |
| `editing` | What is under the pointer, and where should it land? | `hit.ts`, `snap.ts` |

### The document

`core/document/types.ts` describes it field by field. A document has a board, default line settings,
layers, and a list of elements: `path`, `component`, `span` (a gap, dashes, a light stretch, another
width), `marker`, `zone`, `prop`, `text`, `image` and `dimension`.

Spans, markers and props are **attached to a line**, not placed near it. An attachment names the line,
the point where a piece of the line starts, and how far along that piece it sits. Editing one end of a
track therefore moves nothing at the other end. When an operation changes which points a line has, it
goes through `edit-paths.ts`, which hangs everything on again at the nearest place.

A component keeps its parameters, and its lines are worked out when needed. They have ids of the form
`<component id>/<number>`, so gaps and markers can sit on them, too. Code that measures or draws lines
asks `document/paths.ts` and never needs to know which kind it got.

### Rules are data

A rule profile (`core/rules/profiles/`) lists what one published rulebook asks for, with clause numbers,
the link and the day it was read. The code that measures is in `core/rules/checks/`. Every rule has one of
three states: *limit* is measured, *unspecified* means the rulebook leaves it open, *manual* needs a
person. The product never calls a track approved, compliant or official.

Where a check cannot give an answer, it says so. A track that was too large to check in time is shown as
not checked, never as passed.

## The studio: `src/studio`

| Folder | Job |
|---|---|
| `state` | One Zustand store (`store.ts`), and the background work: saving, checks, playing back a drive |
| `tools` | What the pointer does on the board. Each tool is an object with `press`, `hover` and `key` |
| `commands` | Everything that can be done by name. `table.ts` feeds the menus, the shortcuts, the right-click menu and the command search |
| `canvas` | The board: view, rulers, the scene as SVG, and the overlay with grips and guides |
| `panels`, `dialogs` | What is around the board, and the windows in front of it |
| `ui` | Form fields and menus that only the studio needs |

### From the mouse to the disk

1. `canvas/Canvas.tsx` turns a pointer event into a place on the board and hands it to the active tool.
2. While something is dragged, the tool shows a **draft** of the document. Drafts are never saved.
3. At the end the tool or command calls `edit(label, change)` in `state/store.ts`. That is one step in the
   history, and the only way the document changes. A change that would make the track larger than the loader
   accepts is refused there (`core/document/size.ts`), so whatever can be drawn can also be opened again.
4. React draws the new scene. Lines that did not change keep their old shapes and are not drawn again.
5. After 180 ms `state/analysis.ts` sends the document to a worker for checks, facts and route. A check that
   takes longer than 10 s is stopped.
6. After 700 ms `state/autosave.ts` stores the document in the browser. If the page is closed before that, the
   change waits in `localStorage` for the next visit.

## What is stored: `src/storage`

| Where | What |
|---|---|
| IndexedDB `trackforge` / `tracks` | One small entry for each track: name, size, picture, revision |
| … / `documents` | The documents |
| … / `versions` | Earlier states: the last 20 made automatically, and all that were given a name |
| … / `parts` | The parts a person has saved to the library. Each one is a small document, see `core/document/part.ts` |
| `localStorage` | Preferences, such as the theme and the grid, and the last change of a page that was closed too early |
| Cache storage | A copy of the site for use without a connection |

Every save names the revision it is based on. If another tab has saved the same track in the meantime,
nothing is written, and the person decides which one to keep. Deleted tracks stay in a bin for 30 days.

The database needs a moment, and a page that closes may not get it. `last-change.ts` therefore writes what is
unsaved to `localStorage`, which works at once, and puts it into the database at the next visit.

`VERSION` in `db.ts` counts the changes to the database itself. A new store needs a higher number and a step in
`onupgradeneeded`, so that the database of somebody who was here before gets it, too.

A share link carries the whole track, packed, behind the `#`. Browsers do not send that part of an address
to the server.

## Nothing from outside is trusted

A document can come from a file, a link, the clipboard, or storage written by an older version of the site.
All of them go through `core/document/parse.ts`. It builds a new document from the fields it knows, checks
every value, and leaves everything else behind. Limits on size, number and total length keep a small hostile
file from freezing the page. Imported SVG is read by our own XML reader and is never put into a page.
Pictures are decoded and drawn again, so nothing but pixels gets in.

A drawing often does not say how large it is. Then nothing is assumed in silence: `Drawing.unitMm` tells what
one unit was taken for, and the studio asks before it goes on.

If you write code that takes a name from a document and looks it up, use `Object.hasOwn` or a `Map`: the
name could be `__proto__`.

## The site around it

- **Pages** are static HTML. Numbers and pictures on them are made during the build from real tracks by the
  engine, so they cannot be out of date. The downloads under `/files/` come from the same code.
- **Content policy.** Astro puts a policy with hashes into every page: scripts, styles, fonts and
  connections only from the site itself. That is why there are no inline scripts and no `style` attributes in
  the pages. The headers a page cannot set for itself are in `public/_headers` (Netlify, Cloudflare Pages) and
  `vercel.json`. A test keeps the two equal.
- **The policy is only active in the built site**, not in `npm run dev`. Look at the build before you trust a
  change to scripts or styles.
- **Without a connection.** `offline/build.mjs` writes `/sw.js` after every build with the list of files to keep.
  Pages come from the network when there is one, so nobody works with an old version.

## How to add …

**a ready-made part.** Write an entry in `core/components/catalog.ts`. The library, the fields and the
previews read that list. (The parts under "My parts" are made by the person who draws, and not in code.)

**a rulebook.** Read the published document yourself. Add a file to `core/rules/profiles/` and list it in
`index.ts` there. Rules that the document does not mention are `unspecified`. Never fill them in from another
event. The page of rulebooks, the rule editor and the checks pick it up. Add the host of the link to the list in
`tests/architecture.test.ts`.

**a check.** Write it in the file for its subject in `core/rules/checks/`. Return what was measured, with places
and elements. The comparison with the limit, the wording and the rule editor follow from its description.

**a command.** Add it to `COMMANDS` in `studio/commands/table.ts`, and its name to a menu in
`studio/panels/TopBar.tsx`. It appears in the command search by itself, and its keys in the list of shortcuts.

**a tool.** Write it in `studio/tools/`, add its id to `ToolId` in `state/store.ts` and its description to `TOOLS`
in `tools/index.ts`, and a line with `toolCommand` to the command table.

**a field of the document.** Change `types.ts` and `parse.ts` together. If older files would be misread, raise
`SCHEMA_VERSION` and add a step to `migrate.ts`, with an old file in `tests/fixtures`.

**an entry in the panel on the right.** The components in `studio/panels/fields.tsx` get `all`: one selected thing,
or several of one type. Read with `same`, which gives null when they differ, and write with `change`, which makes
one undoable step of it. What only makes sense for a single thing is shown when there is `one`.

**a button.** An icon alone needs a name: `IconButton` takes it as `label`. It is read out, and shown to whoever
rests on the button with the pointer or gets there with the keyboard. Words that need an explanation get
`explain()` from `ui/tips.ts`. The attribute `title` does less: it looks different in every browser, and never
appears for the keyboard.

**a template.** Build it with `Draft` in `src/templates/` and list it in `index.ts`. Its page, its pictures and its
files are made by the build.

**a page.** Add a file to `src/pages/` that uses `layouts/Page.astro`, and link to it from `config/site.ts`. The
browser tests find it by themselves.

## Tests

| Command | What it shows |
|---|---|
| `npm run check` | The types, in `.ts`, `.tsx` and `.astro` files |
| `npm test` | The engine, the storage and the rules about the code |
| `npm run build && npm run test:e2e` | The built site in a real browser |

- **Example tracks.** `tests/corpus/tracks.ts` has 28 small tracks with known lengths, radii and problems. Every
  part of the engine is tested against them.
- **Outputs are compared, not only made.** The tests draw what an exporter wrote and compare it with the scene.
  Poppler (`pdftoppm`) draws the PDF files. Where it is not installed, these tests are skipped.
- **Hostile input.** `tests/hostile.test.ts` feeds the program files that try to break or freeze it.
- **Browser tests** use real mouse, keyboard and touch input. A test fails when a page writes an error, or asks
  any other server for anything. They need Chrome, or Firefox with `BROWSER=firefox`. `BROWSER_PATH` names another
  executable, `SITE_DIR` another folder with a built site. What Firefox cannot be told, such as a dark theme or a
  finger instead of a mouse, is skipped there.
- **The test browser has a mouse and scroll bars,** as most people at a desk do. Chrome without a window believes
  that it has neither, and then nobody sees what these two do to a page. `tests/e2e/browser.ts` tells it otherwise.
- **A test may not depend on speed.** GitHub's computers can be much slower than yours. With `SLOW=6` Chrome runs
  six times slower, and a test that does not wait for what it needs fails.

GitHub runs all of them for every push (`.github/workflows/check.yml`).
