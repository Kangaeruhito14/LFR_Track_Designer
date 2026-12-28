# TrackForge

Design competition tracks for line-following robots: draw them in real millimetres, check them against
published rulebooks, let a simulated robot drive them, and print them at true size. It runs in the browser,
without an account, and nothing you draw leaves your computer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/assets/studio-dark.png">
  <img src="src/assets/studio-light.png" alt="The studio with a finished track: the library on the left, the board in the middle, the results of the checks on the right">
</picture>

## What it does

- **Draws tracks, not pictures.** Lines have a width and exact radii. Gaps, dashes, dark blocks, start and finish
  sit on the line and move with it. 25 ready-made parts, from zigzags to split diamonds, snap together at their ends,
  and so do the parts you make yourself. All things of one kind can be changed in one go.
- **Checks them.** Eight rule profiles, seven of them written from published rulebooks and linked to them, say what
  does not fit, show where, and repair much of it. What a rulebook leaves open is shown as open.
- **Drives them.** A simulated robot follows the drawn line with its sensors, and shows where it is slow and where it
  loses the line.
- **Prints them at true size:** as one sheet for a print shop, as strips for a roll, or as pages of A4, A3 or Letter
  with a map for putting them together.
- **Works with other programs.** Files: PDF, SVG, PNG, DXF with outlines for vinyl cutters, and a table of the route
  for programming a robot. It reads SVG drawings from Illustrator, Inkscape, Figma or CAD, and has photos to trace.
- **Starts from something finished.** Eight templates, each with ready PDF files.

The [guide](src/pages/guide.astro) on the site explains all of it, and `?` in the studio lists the keys.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.23.4 or newer. The project is tested with version 24.

```bash
npm ci
```

```bash
npm run dev
```

Then open <http://localhost:4331>. There is nothing to configure: no database, no keys, no `.env`.

| Command | What it does |
|---|---|
| `npm run dev` | Shows the site while you change it |
| `npm run build` | Writes the finished site into `dist/` |
| `npm run preview` | Shows the finished site |
| `npm run check` | Checks the types |
| `npm test` | Tests the engine, the storage and the structure of the code |
| `npm run test:e2e` | Uses the finished site in a real Chrome. Build it first. With `BROWSER=firefox` in Firefox |

GitHub runs the checks and all tests for every push.

## Put it on the web

The result of the build is a folder of files, so any web host will do. The site has to lie at the root of a domain
or subdomain. An address with a folder, such as `name.github.io/repository`, does not work.

- **Vercel.** Import the repository. Everything else is in `vercel.json`.
- **Netlify or Cloudflare Pages.** Build command `npm run build`, folder `dist`, and the variable `SITE_URL` with the
  public address, for example `https://tracks.example.org`. It is used in the links for search engines.
- **Your own server.** Set `SITE_URL` while you build, copy `dist/`, answer unknown addresses with `404.html`, and send
  the headers that are listed in `public/_headers`. Use HTTPS: without it browsers do not keep the site for use
  without a connection.

After the first visit the site also works without the internet.

## Privacy and security

There is no server that could store or leak anything. Tracks and settings are kept by the browser, on the device where
they were drawn. They move only as files, or as links that carry the whole track behind the `#`, a part of the address
that browsers do not send.

- No accounts, no cookies, no statistics, and no request to any other address. A test fails if that ever changes.
- A strict content policy: only scripts of the site itself run, and they may not talk to anyone else.
- Files, links and pasted drawings count as untrusted. They are read by our own code into a new document that only
  knows its own fields, with limits on size, and are never put into the page.

This also means that nobody can bring back a track that was only in one browser. "My tracks" makes a backup of all
tracks and own parts as one file.

## What to know before you rely on it

- The checks compare a drawing with rules that were written down by hand on the date shown beside them. Only the
  organiser of an event decides whether a track is allowed.
- The test drive is a simple model. A real robot can do better or worse.
- Every push is tested in Chrome and in Firefox. Phones were only tested with the emulation of these browsers, and
  Safari was not tested.
- DXF files use the old version R12, because most programs can read it. It has no free curves, so these become short
  straight pieces, about 0.02 mm beside the curve at most.
- Texts stay texts in SVG and DXF. Turn them into curves before you cut them.

## For developers

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains the folders, the way from the mouse to the disk, and how to add
a part, a rulebook, a check, a tool or a template. [The design document](docs/design/2026-12-27-local-first-rebuild.md)
says why it was built this way.

In short: `src/core` is the engine. It has no dependencies and knows nothing about browsers, and everything else uses it.
`tests/architecture.test.ts` keeps it that way.

The most useful help is a rulebook that is still missing. Please open an
[issue](https://github.com/Kangaeruhito14/LFR_Track_Designer/issues) with a link to the published document.

## Licence

This project is proprietary. All rights reserved. The [terms](src/pages/terms.astro) on the site say what everybody may
do with it, and that the templates may be used for any event.
