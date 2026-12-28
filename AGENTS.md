# TrackForge: briefing for agents

Read this before you touch anything. It gives a fresh agent (Claude, Gemini, or any other) the context that is
not visible in the code. `CLAUDE.md` is a link to this file.

## 1. What this is

A website for designing competition tracks for line-following robots: draw, check against rulebooks, test-drive,
print at true size. People drew such tracks in Adobe Illustrator before.

**Decided by the owner on 27 December 2026: no accounts, no server, no data that leaves the browser.** Do not bring
back logins, a database, payments, statistics, or any request to another address, not even for a font.

| Read | For |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | How it is built, and how to add a part, a rulebook, a check, a tool, a template |
| [`docs/design/2026-12-27-local-first-rebuild.md`](docs/design/2026-12-27-local-first-rebuild.md) | Why it is built this way, and what was left out on purpose |
| [`README.md`](README.md) | How to run it, test it and put it on the web, and its known limits |
| `LFR_Track.md` | The first specification, with 192 numbered sections |

The specification still stands for the studio, the tracks and the quality of the work. The decision above replaces
its sections on accounts, roles, administration, billing, teams, public profiles and the database. The sections that
matter most:

- **§162**: the document, the drawing on screen and the exporters are separate layers.
- **§180**: this is not "Canva for engineers". The editor knows what a line, a radius, a junction and a start are.
- **§4 and §148**: no button that does nothing, no message about something that did not happen.
- **§181**: no AI, collaboration, Webots or marketplace before everything on that list is excellent.
- **§147 and §182**: after every step, run it, look at the console, use it, and repair what is wrong before you go on.

## 2. Rules that no test can check

- **Everything we say must be true in the code.** That goes for pages, windows, messages and these documents. Before you
  write that something works, find the line that does it.
- **Never call a track approved, compliant or official.** The program compares a drawing with rules that somebody wrote
  down from a published document. What it could not measure, it names.
- **A rule comes from the rulebook itself.** Read the published document, note the clause, the link and the day. What it
  does not mention is `unspecified`, never a value from another event.
- **Numbers have units,** and are not more exact than they are known.
- **Files, links and the clipboard are untrusted.** They go through `core/document/parse.ts` or `core/import`.
- **Plain words.** Short sentences, British spelling, no jargon. A message says what happened and what to do next.
- **Comments say why,** in one or two lines. The name of a thing should already say what.

The structure is checked by `tests/architecture.test.ts`: which folder may use which, no circles, no dead files, no
requests to other addresses. When it fails, the code is in the wrong place more often than the rule is wrong.

## 3. Running it

Use Node 24 (`nvm use` reads `.nvmrc`). Astro refuses versions before 22.23.4.

```bash
npm run dev
```

It listens on port **4331**. On the owner's computer port 4321 can belong to another project, so make sure that you look
at the right site:

```bash
curl -s http://localhost:4331/ | grep -o '<title>[^<]*</title>'
```

- The content policy only exists in the built site. Test every change to scripts, styles or workers with
  `npm run build` and `npm run preview`.
- One browser test: `npx vitest run --config vitest.e2e.config.ts storage -t "last change"`. It uses `dist/`, or the
  folder in `SITE_DIR`. Without a new build you test the old site.
- Pictures of failed browser tests are in `trackforge-e2e` in the folder for temporary files.
- `node scripts/pictures.mjs studio` makes the pictures of the studio for the home page again, while `npm run dev` is
  running. Do that when the studio looks different.

## 4. When something is done

It is done when somebody could use it in a real browser and it worked: with the mouse, with the keyboard, on a phone's
width, in the light and in the dark theme, with nothing in the console. That it compiles proves nothing, and a part that
nothing uses has not been delivered. Then it gets a test, so that it stays that way.

Report what a person can do now, and what you did not test. Never count lines or commits.

## 5. Open points

- Safari and real phones have never been tested. Phones were tested with Chrome's emulation.
- On the map that is printed with many pages, the white boxes behind the names of the pages cover parts of the track.
- The checks find two library parts whose ends almost meet, but only the end of a drawn line can be repaired with one
  click.
- `npm audit` lists findings in `svgo`, which Astro uses. It only runs during the build, on our own pictures.
- The database of the first version is not part of this project any more. What happens to it is up to the owner.

## 6. The knowledge graph

`graphify-out/` holds a graph of the code. Ask it before you search through many files. It answers best for exact names:
who uses something and what it uses, and what a change would reach.

```bash
graphify explain "saveTrack"
```

```bash
graphify affected "applyFix"
```

Run `graphify update .` after large changes. `graphify-out/AUDIT_2026-08-28.md` describes the first version and is
history.

## 7. Astro

Documentation: <https://docs.astro.build>. This site uses version 7 with static output, and React only for the studio
and the list of tracks.
