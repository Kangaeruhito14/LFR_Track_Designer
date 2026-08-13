# MASTER BUILD PROMPT

## Build a Production-Grade Canva + Illustrator Style LFR / Robotics Track Design SaaS Platform

You are an expert product architect, senior UX/UI designer, frontend engineer, backend engineer, database architect, security engineer, SaaS engineer, graphics-editor engineer, SEO engineer, accessibility specialist, performance engineer, and DevOps engineer.

Your task is to design and implement a **complete, production-oriented, professional web application** for creating advanced **Line Follower Robot (LFR), robotics competition, autonomous robot and track layouts**.

This is NOT a simple landing page.

This is NOT a generic drawing website.

This is NOT a Canva clone with the word “LFR” changed.

This is a serious domain-specific design platform inspired by the usability of Canva and the creative control of Adobe Illustrator, but specifically engineered for **robotics track design**.

The product should feel like a real SaaS product that could eventually be used by:

* individual robotics enthusiasts
* university robotics clubs
* school robotics teams
* engineering students
* robotics competition organizers
* trainers and instructors
* research labs
* professional robotics teams
* event organizers
* teachers
* educational institutions
* competition judges
* autonomous robot developers
* LFR manufacturers
* STEM education programs

The product must be useful enough that someone can open it and independently create a professional track without needing to know graphic-design software.

---

# 1. PRODUCT VISION

Create a web platform where a user can:

1. Create a new robotics track.
2. Start from a blank canvas.
3. Choose a professional track template.
4. Drag and drop predefined robotics-track components.
5. Draw completely custom paths.
6. Draw smooth curves using Bézier/pen tools.
7. Edit existing path nodes.
8. Create straight lines, arcs, loops, spirals, S-curves and complex shapes.
9. Create intersections and junctions.
10. Create broken-line/gap sections.
11. Add start and finish zones.
12. Add bridge sections.
13. Add obstacle areas.
14. Add object-picking areas.
15. Add ramps.
16. Add checkpoints.
17. Add directional markers.
18. Add branches.
19. Add dead ends.
20. Add crossings.
21. Add sharp turns.
22. Add U-turns.
23. Add hairpins.
24. Add serpentine sections.
25. Add concentric/spiral sections.
26. Add custom objects.
27. Add labels and annotations.
28. Measure distances and angles.
29. Snap objects to grid.
30. Snap paths to other objects.
31. Set exact line width.
32. Set exact dimensions.
33. Set real-world scale.
34. Design using centimeters, millimeters, meters or inches.
35. Design at competition scale.
36. Duplicate objects.
37. Group objects.
38. Lock objects.
39. Hide objects.
40. Manage layers.
41. Undo/redo unlimited or intelligently bounded.
42. Zoom in/out smoothly.
43. Pan across a large/infinite canvas.
44. Rotate objects.
45. Resize objects.
46. Edit path points.
47. Copy/paste.
48. Multi-select.
49. Align objects.
50. Distribute objects.
51. Mirror/flip objects.
52. Create reusable components.
53. Save designs automatically.
54. Reopen previous designs.
55. Rename designs.
56. Organize designs into folders/projects.
57. Duplicate designs.
58. Export designs.
59. Share designs.
60. Publish public designs optionally.
61. Collaborate in future-ready architecture.
62. Compare versions.
63. Generate printable tracks.
64. Generate competition-ready PDFs.
65. Export SVG.
66. Export PNG.
67. Export high-resolution raster output.
68. Export structured track data such as JSON.
69. Eventually export Webots-compatible geometry/data.
70. Eventually support machine-readable track specifications.

The platform should therefore be thought of as:

**Canva + Illustrator + Figma + robotics track engineering tools**

but simplified specifically for robotics-track creation.

---

# 2. PRODUCT NAME

Use a temporary professional working brand during development.

Working name:

**TrackForge**

Possible tagline:

**Design. Simulate. Compete.**

Secondary tagline:

**The professional track designer for robotics teams.**

Do not permanently hard-code the brand into architecture.

Make the brand name configurable from a centralized configuration file/database setting.

The visual identity should communicate:

* robotics
* engineering
* precision
* creativity
* speed
* competition
* intelligent design
* modern SaaS
* trust
* technical sophistication

Avoid making the website look like:

* a school project
* an Arduino hobby page
* a generic AI website
* a cheap template
* an overdecorated gaming website

It should look like a serious startup/product.

---

# 3. CORE DESIGN PHILOSOPHY

The application must satisfy three competing goals:

### A. Beginner friendliness

A beginner should understand:

* where to click
* where to start
* how to add a line
* how to add a curve
* how to move an object
* how to save
* how to export

without reading documentation.

### B. Professional control

An experienced designer must have:

* precise measurements
* coordinate editing
* path editing
* exact angles
* line thickness
* radius
* snapping
* grid control
* layers
* reusable components
* advanced geometry

### C. Visual simplicity

Do not expose 200 controls at once.

Use progressive disclosure:

Beginner:
simple toolbar.

Intermediate:
context-sensitive settings.

Advanced:
precision panel / properties / transform / geometry controls.

---

# 4. IMPORTANT: DO NOT BUILD A STATIC MOCKUP

Everything must be functional.

Do not create fake buttons.

Do not make placeholder menus that do nothing.

Do not create fake dashboards.

Do not create fake pricing checkout.

Do not create fake authentication.

Do not store permanent user data only in localStorage.

Do not make “Save” simply display “Saved!” without actually persisting data.

Do not make “Export” show a fake success message.

Do not make “Delete account” do nothing.

Do not make admin statistics hard-coded.

Do not hard-code fictional user counts.

Do not hard-code fake payment status.

Implement the real flows.

Where an external integration needs credentials that are not yet available, create the complete integration architecture, environment variables, configuration UI, server-side endpoint/Edge Function, error handling and setup documentation.

---

# 5. PRIMARY TECHNOLOGY ARCHITECTURE

Preferred stack:

## Public website

* Astro
* React where interactive islands are necessary
* TypeScript
* Tailwind CSS
* accessible semantic HTML

## Application/editor

Use React for the heavy interactive editor.

Use a professional canvas/vector engine.

Preferred candidates:

* Konva.js / React-Konva
* Fabric.js
* tldraw SDK

Do not blindly choose one.

Evaluate which is best for:

* Bézier paths
* node editing
* infinite canvas
* object transforms
* custom shapes
* snapping
* selection
* performance
* export
* custom robotics-specific tools

For the Track Designer, prioritize **precise vector/path manipulation** over whiteboard-like collaboration.

If tldraw is used, extend it rather than forcing its native UX into something unsuitable for engineering design.

If Konva/Fabric is more appropriate for custom path editing, use it.

Architecture must allow replacing the canvas engine later without rewriting the backend.

---

# 6. ASTRO ROLE

Use Astro intelligently.

Astro should handle:

* home page
* about
* features
* templates
* resources
* blog
* documentation
* pricing
* FAQ
* contact
* legal pages
* SEO pages
* public template pages
* public profile pages
* marketing sections

Heavy editor interaction should be loaded only where needed.

Do not ship the entire editor JavaScript bundle to every visitor on the home page.

Use lazy loading and code splitting.

The editor should load only when the user opens:

`/app/editor/...`

---

# 7. SUPABASE BACKEND

Use this Supabase project:

https://eeuynsauxefgcbbfhyug.supabase.co

Important:

Do NOT hard-code secret credentials into frontend code.

The public Supabase URL may be placed in public runtime configuration.

The Supabase publishable/anon key must be stored through environment configuration.

Never expose:

* service role key
* database password
* Stripe secret key
* OAuth client secret
* webhook secret
* other backend secrets

Never commit `.env`.

Create:

`.env.example`

with documentation.

Example variables:

PUBLIC_SUPABASE_URL=
PUBLIC_SUPABASE_ANON_KEY=

SUPABASE_SERVICE_ROLE_KEY=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

PUBLIC_STRIPE_PUBLISHABLE_KEY=

RESEND_API_KEY=

SENTRY_DSN=

etc.

Only use the variables actually needed.

---

# 8. SUPABASE AUTHENTICATION

Implement real authentication using Supabase Auth.

Required methods:

### Google

Primary:

**Continue with Google**

Use proper OAuth flow.

### Email/password

Include:

* sign up
* sign in
* sign out
* email verification
* forgot password
* reset password
* update password

### Future-ready providers

Architect for:

* GitHub
* Apple
* Microsoft

but do not necessarily enable them unless configured.

Authentication UX must feel polished.

---

# 9. AUTHENTICATION UX

Create:

`/login`

`/signup`

`/forgot-password`

`/reset-password`

`/verify-email`

`/auth/callback`

Google login should be prominently available.

Example:

Continue with Google

──────── or ────────

Email

Password

[Sign in]

Don't have an account? Create one.

Authentication pages should use beautiful but restrained product visuals.

---

# 10. ACCOUNT MODEL

Create a proper user profile system.

Supabase auth user:

`auth.users`

Application profile:

`profiles`

Possible fields:

* id
* email
* display_name
* username
* avatar_url
* bio
* country
* organization
* robotics_club
* experience_level
* preferred_units
* theme_preference
* locale
* created_at
* updated_at

Never duplicate sensitive auth information unnecessarily.

---

# 11. USER ROLES

Define roles such as:

* user
* creator
* moderator
* support
* admin
* super_admin

Do not rely only on frontend role checks.

Authorization must be enforced server/database side.

---

# 12. ROW LEVEL SECURITY

Enable RLS on all exposed application tables.

Design explicit policies.

Every private object must belong to a user/account/workspace.

Users should only see:

* their own private projects
* projects explicitly shared with them
* public projects
* organization/team projects they have permission to access

Never trust a `user_id` supplied by the client.

Use authenticated identity from Supabase auth context.

---

# 13. PROJECT / DESIGN DATA MODEL

A design should be a first-class database object.

Create something equivalent to:

`projects`

Fields:

* id
* owner_id
* workspace_id
* name
* description
* slug
* thumbnail_url
* design_json
* document_version
* canvas_width
* canvas_height
* unit
* scale
* line_width
* background_type
* visibility
* status
* created_at
* updated_at
* last_opened_at
* deleted_at

But do NOT keep arbitrarily large design documents in a single database row forever.

Design architecture for:

* document metadata in Postgres
* structured design content
* version snapshots
* optional compressed design blobs
* generated preview images in Storage
* export artifacts in Storage

---

# 14. PROJECT VERSIONING

Implement future-friendly version architecture.

Tables such as:

`project_versions`

Include:

* id
* project_id
* version_number
* created_by
* snapshot
* created_at
* message

Users should eventually be able to:

* see previous versions
* restore a version
* duplicate from a version

At minimum, implement autosave snapshots.

---

# 15. FOLDERS / ORGANIZATION

Users need a Canva-like project manager.

Allow:

* folders
* projects
* favorites
* recently opened
* archived
* trash

Example:

My Designs

* Competition 2026

  * BUET
  * University Internal
  * Practice
  * Master Track

Implement search.

Implement sorting:

* updated
* created
* name
* favorites

---

# 16. MAIN APPLICATION DASHBOARD

Route:

`/app`

Design inspiration:

modern Canva/Figma dashboard, but not copied.

Sections:

### Header

Logo

Search

Create Design

Notifications

Help

Avatar

### Main

Welcome section

Quick create cards:

* Blank Track
* Competition Track
* Practice Track
* Import Track
* Use Template

### Recent Designs

Large thumbnail cards.

### Templates

Scrollable template categories.

### Your Folders

### Recent Activity

### Upgrade CTA

Do not overwhelm the user.

---

# 17. CREATE DESIGN FLOW

The user clicks:

**Create a Track**

Modal:

### Start from

* Blank canvas
* Template
* Import SVG
* Import image
* Import previous project

### Track type

* LFR
* Line follower
* Maze
* Autonomous robot
* Obstacle avoidance
* Mixed robotics track
* Custom

### Canvas

Presets:

* A4 portrait
* A4 landscape
* A3
* Competition floor
* 2m × 2m
* 3m × 3m
* 4m × 4m
* 6m × 6m
* Custom

### Measurement

* mm
* cm
* m
* inch

### Scale

Example:

1 px = 1 mm

or

1:10

or

1:20

or actual size

---

# 18. EDITOR UI — MAJOR REQUIREMENT

The editor must feel like a professional design program but remain beginner friendly.

Suggested structure:

---

## Top bar

Project name
Undo
Redo
Save state
Zoom
Preview
Share
Export
Help
Account
-------

## Left toolbar

Select
Hand
Pen
Node
Line
Arc
Curve
Freehand
Rectangle
Circle
Path
Track Components
Text
Measure
Grid
Template
Image
Import

---

## Center

Infinite/large canvas

---

## Right properties panel

Context-sensitive properties.

---

## Bottom

Status bar
Coordinates
Zoom
Units
Selection size
Scale

---

---

# 19. LEFT TOOLBAR

Create a hierarchy.

## Basic

* Select
* Pan
* Zoom
* Undo
* Redo

## Drawing

* Pen
* Pencil
* Line
* Polyline
* Arc
* Bézier curve
* Freehand
* Shape

## Track

* Track path
* Junction
* Crossing
* Start
* Finish
* Gap
* Checkpoint
* Bridge
* Ramp
* Obstacle
* Pickup zone
* Drop zone
* Direction arrow

## Engineering

* Measure
* Dimension
* Grid
* Guides
* Coordinates

## Utility

* Import
* Image
* Text
* Template

---

# 20. PEN TOOL

This is extremely important.

Implement a real Pen tool.

Supported:

* click → line segment
* click-drag → Bézier handle
* continue path
* close path
* open path
* edit nodes
* convert node type
* smooth node
* corner node
* symmetric handle
* independent handles

Keyboard shortcuts:

* Enter → finish path
* Esc → cancel
* Delete → delete selected node
* Shift → constrain
* Alt → alternate handle editing

---

# 21. NODE EDITOR

When the Node tool is selected:

Show anchor points.

Allow:

* move node
* add node
* delete node
* split path
* join path
* convert line to curve
* convert curve to line
* smooth
* sharpen
* align handles

Display:

* X
* Y
* angle
* distance
* handle coordinates

---

# 22. TRACK PATH SYSTEM

Do not treat the track as merely a black graphical line.

Represent track paths semantically.

A track should have:

* geometry
* centerline/path
* width
* surface style
* start/end metadata
* component relationships
* optional semantic tags

Example:

```text
TrackPath
 ├── geometry
 ├── width
 ├── color
 ├── layer
 ├── segment types
 └── metadata
```

This is important for future simulation/export.

---

# 23. TRUE VECTOR PATH ARCHITECTURE

Internally store paths using vector geometry.

Prefer:

* SVG path representation
* structured segments
* Bézier control points
* arcs
* line segments

Do not store only screenshots.

Do not rasterize the design as the primary representation.

---

# 24. TRACK WIDTH

Allow exact line width.

Examples:

5 mm

10 mm

15 mm

20 mm

25 mm

30 mm

Custom.

Show live dimension.

Allow global line-width changes.

If the user changes line width:

entire track may update consistently.

---

# 25. GRID

Professional grid.

Options:

* no grid
* 1 mm
* 5 mm
* 10 mm
* 1 cm
* 5 cm
* 10 cm
* 25 cm
* 50 cm
* 1 m

Features:

* snap to grid
* snap to points
* snap to paths
* snap to intersections
* snap to angles

---

# 26. SMART GUIDES

Use smart guides similar to professional graphics applications.

When moving an object:

show:

* center alignment
* edge alignment
* equal spacing
* perpendicular alignment
* parallel alignment
* intersection alignment

---

# 27. TRACK-SPECIFIC COMPONENT LIBRARY

This is the primary differentiating feature.

Create a dedicated library.

Categories:

### Basic

* straight
* curve
* S curve
* U turn
* hairpin
* 90° turn
* 180° turn

### Advanced

* spiral
* loop
* double loop
* clover
* figure 8
* tight coil
* serpentine
* switchback
* zigzag
* comb
* sawtooth

### Junctions

* T junction
* Y junction
* X crossing
* 4-way crossing
* split
* merge
* branch
* dead end

### Difficulty

* narrow section
* sharp section
* gap
* broken line
* offset line
* diagonal transition
* mixed width

### Robotics challenges

* bridge
* ramp
* obstacle zone
* object pickup
* object drop
* checkpoint
* tunnel
* gate
* restricted zone

---

# 28. SMART COMPONENTS

Do not make components merely decorative SVGs.

For example:

When user drops a:

**Spiral**

show properties:

* number of turns
* inner radius
* outer radius
* spacing
* direction
* line width

When user drops:

**S curve**

properties:

* width
* height
* radius
* amplitude
* number of bends

When user drops:

**Junction**

properties:

* branch angle
* branch length
* width
* direction

This turns the system into a true engineering-oriented designer.

---

# 29. TEMPLATE SYSTEM

Create a professional template gallery.

Categories:

### Beginner

* Straight + Curve
* Basic U-turn
* Simple S-track

### Intermediate

* Sharp Corner
* S + Junction
* Loop + Crossing
* Broken Line

### Advanced

* Spiral
* Comb
* Double Loop
* Dense Zigzag
* Mixed Junction

### Competition

* BUET-inspired
* India-inspired
* Japan-inspired
* China-inspired
* Thailand-inspired
* International-style

Do not claim templates are official competition tracks unless verified.

Use wording such as:

“Competition-inspired”

“Practice template”

“University-style”

---

# 30. TEMPLATE SEARCH

Filters:

* difficulty
* size
* track type
* obstacles
* junctions
* gap
* spiral
* bridge
* time
* popularity

Search by keyword.

---

# 31. TEMPLATE CARD

Every card shows:

* preview
* title
* difficulty
* approximate size
* line width
* major challenges
* estimated build time
* tags
* author if community-created

Buttons:

Use Template

Preview

Favorite

---

# 32. LAYERS

Implement a real layer panel.

Features:

* add layer
* rename
* delete
* reorder
* hide
* lock
* opacity

Suggested default layers:

1. Background
2. Track
3. Track Components
4. Obstacles
5. Markers
6. Labels
7. Measurements
8. Notes

---

# 33. GROUPS

Allow grouping.

Examples:

Select an entire obstacle:

Group.

Move together.

Scale together.

Lock group.

Ungroup.

---

# 34. BOOLEAN / PATH OPERATIONS

Where technically feasible, implement:

* union
* subtract
* intersect
* split
* merge
* outline
* convert to path

This can be extremely useful for creating complex tracks.

---

# 35. TEXT TOOL

Allow:

* heading
* label
* annotation
* start
* finish
* obstacle label
* dimensions
* notes

Text styling:

* font
* size
* weight
* alignment
* color
* rotation

---

# 36. MEASUREMENT TOOL

Implement a professional measurement system.

When measuring:

display:

Distance:

`152.4 mm`

Angle:

`37.5°`

Also show:

X difference

Y difference

radius where relevant.

---

# 37. SCALE SYSTEM

Very important.

Users should be able to design:

### Actual scale

6m × 6m

### Scaled model

1:10

### Printable design

1:5

The application must retain actual physical dimensions.

---

# 38. REAL-WORLD TRACK MODE

Add a “Real-world dimensions” panel.

Example:

Track width:

20 mm

Arena:

6000 × 6000 mm

Start marker:

300 × 300 mm

Finish marker:

300 × 300 mm

Users can precisely configure values.

---

# 39. BACKGROUND / FLOOR

Allow:

* white
* grey
* black
* competition mat
* custom color
* image reference

But distinguish:

**visual background**

from

**actual track geometry**.

---

# 40. REFERENCE IMAGE MODE

Allow the user to import a competition track image.

Features:

* upload image
* place image
* resize
* rotate
* opacity
* lock
* trace manually
* image-to-path assistance architecture
* hide reference

This is highly useful for recreating reference tracks.

---

# 41. IMAGE TRACING

Future-ready architecture for an optional AI-assisted feature:

User uploads a track image.

System attempts to detect:

* black line
* path
* start
* end
* junction
* obstacles
* major geometric structure

Then presents detected geometry for user approval.

Do not pretend image analysis is perfect.

Always allow manual correction.

---

# 42. CANVA-LIKE UX

The platform should strongly focus on usability.

Important details:

* rounded controls
* contextual toolbar
* hover tooltips
* keyboard shortcuts
* empty-state onboarding
* command palette
* searchable actions
* responsive dialogs
* smooth transitions
* undo toast
* autosave indicator
* subtle animations

But avoid excessive animation inside the editor.

The editor must prioritize precision.

---

# 43. COMMAND PALETTE

Implement:

`Ctrl/Cmd + K`

Examples:

“Add spiral”

“Set line width 20mm”

“Show grid”

“Export SVG”

“Duplicate selected”

“Align center”

“Open templates”

This gives beginners a discoverable alternative to memorizing tools.

---

# 44. KEYBOARD SHORTCUTS

Examples:

V = Select

H = Hand

P = Pen

L = Line

A = Arc

B = Bézier

T = Text

M = Measure

G = Grid

Ctrl/Cmd + Z = Undo

Ctrl/Cmd + Shift + Z = Redo

Ctrl/Cmd + S = Save

Ctrl/Cmd + E = Export

Delete = Delete

Esc = Cancel

Space = temporary pan

Document and expose all shortcuts.

---

# 45. RESPONSIVE DESIGN

Public website:

Fully responsive.

Editor:

Desktop-first.

For mobile:

provide:

* viewer
* simple editing
* project browsing
* comment/approval

Do not attempt to force the complete professional editor into a tiny phone screen.

---

# 46. DARK MODE / LIGHT MODE

Both must look intentional.

Do not simply invert colors.

Light theme:

* clean white/off-white
* deep charcoal text
* subtle borders
* professional green/cyan accent

Dark theme:

* deep slate/navy
* soft white text
* carefully controlled contrast
* bright but not neon accent

Suggested brand direction:

Primary:

#10B981

Secondary:

#22D3EE

Dark background:

#0B1220

Light background:

#F8FAFC

Accent should not dominate the UI.

Make colors configurable through design tokens.

---

# 47. HOMEPAGE

Create a highly polished homepage.

It must immediately explain:

**What is this?**

**Who is it for?**

**Why is it better?**

Hero:

Headline:

**Design Better Robotics Tracks. Faster.**

Supporting line:

**A professional online track designer built for LFR teams, robotics clubs, competition organizers, educators, and autonomous robotics enthusiasts.**

Primary CTA:

**Start Designing Free**

Secondary CTA:

**Explore Templates**

Hero visual:

A beautiful animated track drawing.

The track should progressively draw itself.

Small robotics markers can animate.

Use subtle parallax.

Create the feeling that the user is entering the designer.

---

# 48. HOMEPAGE HERO INTERACTION

On scroll:

track expands.

Camera subtly moves.

Different sections of the track highlight:

* sharp turn
* spiral
* junction
* gap
* bridge
* finish

Use 3D-feeling depth where appropriate.

Do not create actual 3D rendering merely for decoration.

Prefer subtle:

* perspective
* parallax
* layered shadows
* depth
* animated gradients
* floating cards

---

# 49. HOMEPAGE SECTION PLAN

1. Navigation
2. Hero
3. Interactive track preview
4. “Built for robotics”
5. Feature grid
6. Editor showcase
7. Templates
8. How it works
9. Why teams use it
10. Design → Export → Simulate
11. Real-world dimensions
12. Community gallery
13. Pricing
14. FAQ
15. Final CTA
16. Footer

---

# 50. FEATURE SECTION

Cards:

### Draw Anything

Precision vector tools.

### Build Faster

Robotics-specific components.

### Measure Everything

Real-world dimensions.

### Start from Templates

Competition-inspired layouts.

### Export Professionally

SVG, PNG, PDF and structured data.

### Organize Projects

Projects, folders and versions.

### Design for Simulation

Keep geometry structured for future Webots integration.

---

# 51. “DESIGN → SIMULATE → COMPETE”

Create a flagship section.

Visual flow:

Design

↓

Validate

↓

Export

↓

Simulate

↓

Test

↓

Improve

↓

Compete

This aligns strongly with the robotics workflow.

---

# 52. FUTURE WEBOTS INTEGRATION

Architect the document model so that a project can later generate:

* track geometry
* dimensions
* line width
* coordinates
* component metadata

Possible export:

```json
{
  "units": "mm",
  "arena": {
    "width": 6000,
    "height": 6000
  },
  "trackWidth": 20,
  "segments": []
}
```

The UI should be future-proof for:

**Export for Webots**

**Export for simulation**

**Generate simulation package**

These can initially be marked “Coming Soon” if actual Webots generation is not yet implemented.

Do not fake the feature.

---

# 53. COMMUNITY GALLERY

Allow users to publish designs.

Public gallery:

* latest
* popular
* featured
* competition-inspired
* beginner
* advanced

Cards:

Preview

Creator

Likes

Uses

Difficulty

Tags

---

# 54. PUBLIC DESIGN PAGE

Example:

`/designs/spiral-challenge-2026`

Show:

* design preview
* dimensions
* difficulty
* features
* creator
* created date
* version
* tags
* likes
* clone button
* use template
* report button

Private design data must never leak through public endpoints.

---

# 55. SHARE LINKS

Allow:

Share project

Generate:

Private share link

Public share link

View-only link

Editable collaboration link later

Permissions:

* View
* Comment
* Edit

---

# 56. PRICING / SAAS PLANS

Create real SaaS architecture.

Suggested plans:

## Free

* limited projects
* basic templates
* basic editor
* PNG export
* basic dimensions
* limited storage

## Basic

* more projects
* advanced templates
* SVG/PDF export
* larger storage
* version history

## Pro

* unlimited projects
* all tools
* advanced components
* advanced export
* AI-assisted features
* simulation-oriented export
* priority support

## Team

* shared workspaces
* collaborative projects
* team folders
* permissions
* organization management

## Enterprise

* custom pricing
* organizations
* SSO-ready
* advanced permissions
* support
* institutional controls

Do not hard-code these as final business decisions.

Store plan definitions in a database/config system.

---

# 57. PAYMENT SYSTEM

Use a proper payment provider such as Stripe.

Required architecture:

Frontend:

Pricing → Checkout

Backend:

secure checkout session creation

Webhook:

payment status

Subscription:

active/inactive/trialing/canceled

Database:

subscription status synced from provider

Never trust frontend payment success messages.

Verify webhook signatures server-side.

Store:

* customer_id
* subscription_id
* price_id
* status
* current_period_start
* current_period_end
* cancel_at_period_end

Use Supabase Edge Functions for secure server-side webhook handling where appropriate.

---

# 58. USAGE LIMITS

Plan-based enforcement.

Examples:

Free:

10 projects

Basic:

100 projects

Pro:

unlimited

Enforce limits server-side.

Do not merely hide UI.

---

# 59. BILLING PAGE

Route:

`/app/settings/billing`

Show:

Current plan

Usage

Renewal date

Payment status

Upgrade

Downgrade

Cancel

Invoice/history

Manage subscription

---

# 60. ADMIN PANEL

Create:

`/admin`

Must not be accessible simply by knowing the URL.

Require proper admin authorization.

Dashboard:

* users
* active users
* projects
* published designs
* templates
* subscriptions
* payments
* reports
* support messages
* contact submissions
* system events
* usage
* storage
* feature flags

---

# 61. ADMIN USERS

Admin table should support:

* search user
* view profile
* suspend
* unsuspend
* change role
* view plan
* view projects
* view usage
* see audit history

Do not expose sensitive authentication secrets.

---

# 62. ADMIN TEMPLATE MANAGER

Admin can:

Create template

Edit template

Publish

Unpublish

Feature

Categorize

Set difficulty

Set tags

Set preview

---

# 63. ADMIN CMS

Create lightweight CMS architecture for:

* homepage copy
* FAQ
* blog
* documentation
* announcements
* pricing text
* feature flags

Do not hard-code everything in giant frontend components.

---

# 64. BLOG / RESOURCES

Public routes:

`/blog`

`/blog/[slug]`

`/resources`

`/guides`

Content should be SEO friendly.

Possible articles:

* How to design an LFR competition track
* LFR track design principles
* Common track mistakes
* Designing for autonomous robots
* Understanding line width
* Spiral sections
* Junction design
* Competition preparation

---

# 65. FAQ

Create detailed FAQ.

Categories:

General

Editor

Track Design

Templates

Export

Accounts

Billing

Teams

Simulation

Security

Privacy

---

# 66. ABOUT PAGE

Tell the story of the product.

Do not fabricate founder/team claims.

Use placeholders if necessary.

Structure:

Mission

Problem

Solution

Why robotics

Roadmap

Values

---

# 67. CONTACT PAGE

Functional contact form.

Fields:

Name

Email

Subject

Message

Category

Store submissions securely.

Send notification email.

Protect from spam.

Use rate limiting.

---

# 68. LEGAL PAGES

Create:

`/terms`

`/privacy`

`/cookies`

`/acceptable-use`

`/refund-policy`

`/copyright`

If these are not legally reviewed, clearly label them as templates requiring legal review.

Do not pretend legal advice was provided.

---

# 69. COOKIE CONSENT

Only implement tracking cookies when necessary.

Provide:

Accept all

Reject non-essential

Manage preferences

Do not load unnecessary analytics before consent where legally required.

---

# 70. SEO

Implement technical SEO thoroughly.

Every public page needs:

* title
* meta description
* canonical
* Open Graph
* Twitter/X card
* robots directives
* structured data
* semantic headings
* accessible links
* optimized images

Generate:

`robots.txt`

`sitemap.xml`

sitemap should include:

* home
* features
* templates
* public template pages
* public design pages
* blog
* resources
* FAQ

Do not index:

* `/app`
* `/admin`
* user-private pages
* private projects
* auth pages

unless explicitly intended.

---

# 71. SEO KEYWORD STRATEGY

Build natural keyword clusters around:

Primary:

* LFR track designer
* line follower track designer
* line follower robot track design
* LFR track design online
* robotics track designer
* line follower track generator
* robotics competition track design

Secondary:

* line follower competition track
* LFR competition track
* robot track designer online
* autonomous robot track design
* robotics competition designer
* line follower track template
* LFR track template
* line follower track generator online

Long-tail:

* how to design a line follower robot track
* online LFR track design tool
* professional line follower competition track designer
* create LFR competition track online
* design robotics competition track online

Do not keyword-stuff.

---

# 72. AI SEO / GEO

Make content understandable to search engines and AI assistants.

Use:

* highly descriptive headings
* concise definitions
* entity relationships
* structured data
* FAQs
* explanatory paragraphs
* explicit product capabilities
* comparison content
* stable public URLs

Create relevant Schema.org structured data:

* SoftwareApplication
* WebApplication
* Organization
* WebSite
* FAQPage
* Article
* BreadcrumbList
* Product/Offer where applicable

Only use schema types supported by actual content.

Do not fabricate ratings.

---

# 73. IMAGES

The homepage must not feel visually empty.

Use high-quality generated visual assets for:

* hero
* robotics track illustrations
* editor screenshots/mock scenes
* template previews
* feature cards
* robotics background art
* subtle technical diagrams

Since Google Antigravity has Gemini access, instruct the development workflow to use Gemini/image-generation capabilities where available.

Do not use random unrelated stock images.

Images should visually communicate:

* robotics
* track geometry
* engineering
* competition
* precision

Create image prompts for reusable assets.

Prefer SVG/clean vector-style imagery for diagrams.

---

# 74. IMAGE GENERATION SYSTEM

Create a dedicated folder:

`/public/images/marketing/`

Suggested assets:

hero-track

editor-preview

template-grid

robotics-team

simulation-workflow

competition-track

measurement

export

community

pricing

Do not generate dozens of unnecessary images.

Optimize all images.

Use modern formats where appropriate.

Provide alt text.

---

# 75. 3D FEEL

The site can have subtle 3D/perspective effects.

Use:

* perspective cards
* depth shadows
* floating track boards
* parallax
* perspective grids
* subtle object rotation

Avoid:

* excessive WebGL
* heavy particle systems
* CPU-heavy animations
* distracting effects

Homepage should feel premium without destroying performance.

---

# 76. SCROLL EXPERIENCE

Use scroll-driven storytelling:

Hero

↓

Track forms

↓

Components appear

↓

Measurements appear

↓

Templates appear

↓

Simulation concept

↓

CTA

But keep scroll animations performant.

Respect:

`prefers-reduced-motion`

---

# 77. ACCESSIBILITY

Implement:

* keyboard navigation
* focus states
* proper labels
* ARIA where appropriate
* screen reader-friendly controls
* sufficient contrast
* reduced-motion support
* accessible dialogs
* accessible dropdowns
* accessible tooltips

The editor should not rely exclusively on color.

---

# 78. ERROR HANDLING

Every API operation must handle:

* loading
* success
* validation error
* network error
* permission denied
* expired session
* rate limit
* server error

Provide helpful error messages.

Avoid technical stack traces in production UI.

---

# 79. AUTOSAVE

Editor should autosave.

Show:

Saving...

Saved

Offline changes pending

Save failed

Never lose a user's work silently.

Implement debounced saves.

Do not send every mouse movement as a database write.

Use local state and batched persistence.

---

# 80. OFFLINE / RESILIENCE

At minimum:

* retain unsaved local editor state
* detect network loss
* allow continued editing
* retry save

Future-ready for true offline mode.

---

# 81. PERFORMANCE

Target:

fast initial homepage

fast editor startup

60 FPS-ish interaction where practical

large design support

many path segments

thousands of objects without immediate failure

Use:

* lazy loading
* code splitting
* memoization
* batching
* spatial indexing where appropriate
* debounced persistence
* efficient rendering
* compressed previews

Do not re-render the entire editor when one object moves.

---

# 82. SECURITY

Implement defense in depth.

At minimum:

* Supabase RLS
* server-side authorization
* secure cookies/session handling
* CSRF protections where applicable
* XSS prevention
* input validation
* output escaping
* secure headers
* content security policy where compatible
* rate limiting
* upload restrictions
* file type validation
* size limits
* abuse prevention
* audit logs

Never expose service role credentials.

Never trust client-side subscription status.

Never trust client-provided roles.

Never trust client-provided ownership.

---

# 83. FILE UPLOAD SECURITY

For images/imports:

Validate:

* MIME type
* extension
* content
* file size

Reject dangerous file types.

Restrict uploads to expected formats:

* PNG
* JPEG
* WEBP
* SVG when safely sanitized
* PDF where supported

Sanitize imported SVGs before rendering if necessary.

---

# 84. STORAGE ARCHITECTURE

Use Supabase Storage for:

* avatars
* project thumbnails
* generated exports
* reference images
* public template images
* user assets

Use private buckets for private resources.

Use signed URLs where appropriate.

Use public buckets only where assets truly are public.

---

# 85. DATABASE INDEXING

Add appropriate indexes for:

* owner_id
* workspace_id
* created_at
* updated_at
* visibility
* slug
* template category
* status
* subscription status

Do not blindly index every column.

---

# 86. AUDIT LOG

Create:

`audit_logs`

Events:

* login
* project_created
* project_deleted
* project_shared
* template_created
* subscription_changed
* admin_action
* account_suspended
* export_created

Include:

* actor
* action
* resource
* timestamp
* metadata
* IP where appropriate and legally justified

---

# 87. NOTIFICATION SYSTEM

Create notification architecture.

Examples:

* project shared
* export ready
* template published
* subscription changed
* security event

Database:

`notifications`

Allow:

mark as read

mark all read

---

# 88. SEARCH SYSTEM

Search:

* projects
* templates
* public designs
* resources

Start simple with Postgres full-text/search-friendly fields.

Architect for future vector/semantic search.

---

# 89. AI FEATURES — FUTURE READY

Create an extension point for AI features.

Examples:

### “Describe a track”

User:

“Create an intermediate track with two sharp turns, one crossing, one gap and a spiral.”

System:

generate structured geometry.

### AI refinement

“Make this track harder.”

“Add one more junction.”

“Reduce the spiral radius.”

“Make the track fit inside 3m × 3m.”

### AI explanation

“Explain the challenges in this track.”

Do NOT implement fake AI.

If the API is not configured, expose the UI as disabled/coming soon or implement a real configured provider.

---

# 90. MCP / TOOL INTEGRATION ARCHITECTURE

Design the project so MCP-based development and future agent interaction are easy.

In the development environment, use available MCP integrations for:

* Supabase/database inspection
* documentation lookup
* image generation where available
* repository operations
* testing
* browser automation
* deployment inspection

For the product itself, architect future tool APIs for agent access.

Potential future commands:

`create_track`

`add_component`

`modify_path`

`measure_track`

`export_track`

`validate_track`

`create_webots_package`

---

# 91. TRACK VALIDATION ENGINE

This is an important differentiator.

Create a future-ready validator.

It should eventually detect:

* disconnected path
* impossible gaps
* overlapping segments
* invalid intersections
* too-small radius
* inconsistent line width
* duplicate finish
* missing start
* out-of-bounds geometry
* dimensions exceeding arena
* self-intersections
* orphan components

Display:

### Track Health

Good

Warning

Error

Example:

“Track contains a disconnected segment.”

“Finish marker is not connected to the main path.”

“Minimum curve radius: 70mm.”

This turns the product into more than a drawing application.

---

# 92. DESIGN VALIDATION PANEL

Add:

**Validate Track**

Results:

✓ Path connected

✓ Start detected

✓ Finish detected

⚠ Tight radius: 75mm

✓ Arena bounds

✓ No accidental overlap

This should eventually work on structured geometry.

---

# 93. EXPORT SYSTEM

Export options:

### PNG

* 1x
* 2x
* 4x
* 8x where feasible

### SVG

Editable vector.

### PDF

Print-ready.

### JSON

Machine-readable structured track.

### DXF

Future possibility for engineering/fabrication workflows.

### Webots

Future.

---

# 94. PRINT SYSTEM

Before PDF export:

show:

Print preview.

Options:

* paper size
* orientation
* margins
* scale
* crop marks
* dimensions
* center
* tile across pages

---

# 95. USER SETTINGS

`/app/settings`

Sections:

Profile

Account

Appearance

Units

Editor

Keyboard shortcuts

Notifications

Privacy

Security

Billing

Connected accounts

Delete account

---

# 96. SECURITY SETTINGS

Include:

* change password
* active sessions
* revoke sessions if supported
* OAuth providers
* email verification
* security notifications

Do not expose raw access tokens.

---

# 97. DELETE ACCOUNT

Proper flow:

Danger Zone

Delete account

Require confirmation.

Explain consequences.

Re-authenticate if required.

Delete/deactivate owned data according to retention policy.

Do not simply hide the user.

---

# 98. PRIVACY

Collect minimum required user data.

Provide privacy-friendly settings.

Do not claim compliance with laws unless verified.

Build architecture that can support:

* data export
* account deletion
* consent
* correction

---

# 99. TEAM / WORKSPACE ARCHITECTURE

Prepare for:

Workspace

Members

Roles

Projects

Shared templates

Shared folders

Billing owner

Team plan

Roles:

Owner

Admin

Editor

Viewer

---

# 100. COMMUNITY MODERATION

Public designs need:

Report

Hide

Moderate

Block

Admin review

Reasons:

Spam

Copyright

Abuse

Malicious content

Inappropriate content

---

# 101. MOBILE EXPERIENCE

Public website must feel excellent on mobile.

The editor on mobile should switch to:

* simplified tools
* bottom toolbar
* property sheet
* gesture-friendly controls

Do not show the full desktop UI squashed onto mobile.

---

# 102. HOMEPAGE NAVIGATION

Desktop:

Logo

Product

Solutions

Templates

Resources

Pricing

Community

Sign in

Start Designing

Mobile:

Logo

Menu

Sign in

Start Designing

---

# 103. FOOTER

Columns:

Product

Resources

Company

Support

Legal

Social

Include:

Terms

Privacy

Cookies

Contact

Status

Security

---

# 104. STATUS / SYSTEM PAGE

Optional:

`/status`

Show:

Editor

Authentication

Projects

Export

API

All systems operational

Architect for future monitoring integration.

---

# 105. 404 / ERROR PAGES

Beautiful custom pages.

404:

“Looks like this track took a wrong turn.”

500:

“Something went off the track.”

But maintain professional tone.

Buttons:

Back

Home

Dashboard

---

# 106. EMPTY STATES

Never show blank UI.

Example:

No designs yet.

“Your first track starts here.”

[Create a Track]

---

# 107. ONBOARDING

First login:

Step 1:

What do you design?

* LFR
* Robotics
* Autonomous robot
* Competition tracks
* Education

Step 2:

Experience:

* Beginner
* Intermediate
* Advanced

Step 3:

Preferred units.

Step 4:

Create first design.

Offer guided mini tutorial.

---

# 108. EDITOR FIRST-RUN TOUR

Show 5–7 hints:

1. Canvas
2. Track tools
3. Templates
4. Properties
5. Layers
6. Measure
7. Export

Allow:

Skip

Restart tutorial

---

# 109. PRODUCT ANALYTICS

Use privacy-conscious analytics.

Track product events such as:

* signup
* template_used
* design_created
* export_clicked
* upgrade_started

Do not collect unnecessary personal data.

---

# 110. ERROR MONITORING

Integrate something such as Sentry if configured.

Capture:

* frontend exceptions
* backend errors
* failed exports
* important failed requests

Do not send sensitive project data unnecessarily.

---

# 111. SEO CONTENT ARCHITECTURE

Generate pages around intent, not keyword spam.

Possible:

`/lfr-track-designer`

`/line-follower-track-designer`

`/robotics-track-designer`

`/line-follower-track-templates`

`/robotics-track-templates`

`/competition-track-design`

Each must contain genuinely useful content.

---

# 112. OPEN GRAPH

When a public design is shared:

Generate a beautiful preview image.

Example:

TrackForge

“Spiral Challenge Track”

Difficulty: Advanced

Size: 3m × 3m

This greatly improves social sharing.

---

# 113. DESIGN THUMBNAILS

Automatically generate thumbnails when a project is saved.

Do not render the entire editor at full size just to create every thumbnail.

Use an efficient rendering path.

---

# 114. DATABASE TABLES — STARTING POINT

Create a clean schema around:

* profiles
* roles
* workspaces
* workspace_members
* projects
* project_versions
* folders
* folder_items
* assets
* templates
* template_categories
* template_tags
* project_shares
* public_designs
* likes
* reports
* subscriptions
* plans
* usage_records
* notifications
* contact_messages
* audit_logs
* feature_flags

Add only what is actually needed.

---

# 115. MIGRATIONS

Use proper SQL migrations.

Do not modify production schema manually without migration history.

Create:

`supabase/migrations/`

Keep all schema changes versioned.

---

# 116. SEED DATA

Create seed data for:

* template categories
* sample templates
* plans
* default configuration

Clearly distinguish seed/sample content from user content.

---

# 117. TESTING

Implement tests.

### Unit

Geometry functions

Path calculations

Dimension conversions

Validation

Pricing calculations

Permission helpers

### Integration

Authentication

Project save

Project load

RLS

Export

Subscription state

### E2E

Signup

Google login flow where testable

Create project

Use template

Draw path

Save

Reload

Export

Delete

Upgrade

Admin access

---

# 118. CRITICAL EDITOR TESTS

Test:

* create line
* create curve
* edit node
* undo
* redo
* zoom
* pan
* selection
* multi-selection
* grouping
* layers
* snapping
* exact dimensions
* save
* reload
* export
* large project

Do not consider the editor finished until these work.

---

# 119. BROWSER COMPATIBILITY

Test modern:

* Chrome
* Edge
* Firefox
* Safari

Also test:

* Linux
* Windows
* macOS

The target user is likely to include Linux users.

---

# 120. PERFORMANCE BUDGET

Avoid massive homepage bundles.

Optimize:

* fonts
* images
* JavaScript
* canvas rendering
* API requests

Use lazy loading for:

* editor
* image generation
* advanced templates
* heavy dialogs

---

# 121. DESIGN SYSTEM

Create a centralized design system.

Tokens:

spacing

radius

shadow

color

typography

motion

z-index

breakpoints

Do not scatter arbitrary values throughout hundreds of components.

---

# 122. COMPONENT LIBRARY

Create reusable components:

Button

Input

Select

Modal

Tooltip

Dropdown

Toast

Tabs

Card

Badge

Table

Pagination

CommandPalette

PropertiesPanel

Toolbar

Canvas

LayerPanel

TemplateCard

PricingCard

DashboardCard

UserMenu

---

# 123. FONT SYSTEM

Use a professional modern sans-serif.

Prefer:

Inter

or another permissively usable system/web font.

Do not overload the app with many fonts.

---

# 124. VISUAL LANGUAGE

The product should feel:

* precise
* technical
* optimistic
* premium
* clean
* modern
* approachable

Use technical graphics:

* route lines
* coordinate markers
* dimension lines
* grids
* nodes
* subtle dots
* abstract robotics geometry

---

# 125. DO NOT COPY CANVA

Canva is inspiration for:

* usability
* simplicity
* template discovery
* dashboard structure
* editing comfort

Do not copy:

* exact layout
* logos
* proprietary graphics
* wording
* visual identity
* copyrighted assets

Create an original product identity.

---

# 126. COMPETITION TRACK VISUAL STYLE

Track itself should be visually obvious.

Default:

white canvas

black track

green START

red END

blue measurement guides

orange obstacles

purple checkpoints

But allow custom colors.

In technical/export mode:

Use exact configurable values.

---

# 127. PRINT / ENGINEERING VIEW

Add a toggle:

**Design View**

**Engineering View**

Engineering View can show:

* coordinates
* dimensions
* grid
* path centerline
* segment type
* radius
* angle
* object IDs

---

# 128. TRACK INSPECTOR

When selecting a segment:

Show:

Type:

Curve

Length:

420 mm

Radius:

180 mm

Angle:

72°

Width:

20 mm

Layer:

Track

Allow direct editing.

---

# 129. PATH STATISTICS

Project-level statistics:

Total path length

Number of turns

Sharpest turn

Minimum radius

Number of intersections

Number of gaps

Number of obstacles

Track dimensions

Difficulty score

This can become a very useful robotics feature.

---

# 130. DIFFICULTY SCORE

Create a transparent scoring model.

Do NOT pretend it represents universal competition difficulty.

Call it:

**Design Complexity Score**

Potential factors:

* sharp turns
* min radius
* junction count
* gaps
* path density
* intersections
* loops
* obstacles

Display:

Beginner

Intermediate

Advanced

Extreme

and an explanation.

---

# 131. DESIGN INSIGHTS

Optional panel:

“Your track contains:”

3 sharp turns

1 crossing

2 gaps

1 spiral

Minimum radius: 140 mm

This makes the platform feel intelligent.

---

# 132. PROJECT DUPLICATION

Add:

Duplicate

Copy to folder

Create from this

---

# 133. IMPORT

Support:

SVG

PNG/JPEG reference image

JSON project format

If SVG contains unsupported features:

show warning instead of silently corrupting the design.

---

# 134. EXPORT VALIDATION

Before export:

check:

✓ design has content

✓ no broken geometry

✓ valid page size

✓ valid scale

If warnings:

show them but allow export when safe.

---

# 135. USER HELP

Inside editor:

Help button.

Searchable documentation.

Keyboard shortcut reference.

“Getting Started.”

“Track Components.”

“Export.”

“Measurement.”

---

# 136. DOCUMENTATION

Public documentation:

`/docs`

Sections:

Getting started

Editor

Track tools

Templates

Measurements

Export

Accounts

Teams

Billing

API

Webots integration

---

# 137. API ARCHITECTURE

Future API:

`/api/projects`

`/api/templates`

`/api/export`

`/api/public`

Use authentication.

Never expose unrestricted database endpoints.

---

# 138. API RATE LIMITING

Apply per-user/IP limits to:

* signup
* login attempts where applicable
* exports
* AI generation
* template cloning
* public submissions
* contact form

---

# 139. BUSINESS MODEL ARCHITECTURE

Make the platform capable of:

Free users

Paying users

Teams

Organizations

Template marketplace later

Premium templates later

AI usage credits later

Simulation export credits later

Do not force these into version 1 unless needed.

Architect extensibility.

---

# 140. FEATURE FLAGS

Create feature flag system.

Examples:

ENABLE_AI

ENABLE_WEBOTS_EXPORT

ENABLE_COMMUNITY

ENABLE_TEAMS

ENABLE_COLLABORATION

ENABLE_MARKETPLACE

This lets future features be released safely.

---

# 141. ADMIN FEATURE FLAGS

Admin can toggle selected flags.

Never let arbitrary users manipulate feature flags.

---

# 142. EMAIL

Prepare transactional emails:

Welcome

Verify email

Reset password

Project shared

Export ready

Subscription activated

Payment failed

Subscription canceled

Security alert

Contact confirmation

Use an email provider through secure backend integration.

---

# 143. GDPR-STYLE DATA CAPABILITY

Without making legal claims, architect for:

* data export
* deletion
* consent
* data retention
* account removal

---

# 144. PRIVACY-FRIENDLY DEFAULTS

Do not publicly expose:

* email
* private projects
* internal metadata
* billing details

Default project visibility:

Private.

---

# 145. ADMIN SECURITY

Admin routes:

server-authorized.

Admin actions:

logged.

Sensitive operations:

require additional confirmation.

---

# 146. DEVELOPMENT PROCESS

You are not allowed to build everything in one careless pass.

Work in phases.

## Phase 1 — Foundation

* project architecture
* routing
* design system
* Supabase connection
* auth
* environment
* base security
* database migrations

## Phase 2 — Public website

* homepage
* about
* features
* templates
* pricing
* FAQ
* contact
* legal
* SEO

## Phase 3 — Dashboard

* projects
* folders
* templates
* profile
* settings

## Phase 4 — Editor engine

* canvas
* selection
* pan
* zoom
* line
* shape
* text
* transform
* undo/redo

## Phase 5 — Vector editor

* pen
* Bézier
* node editing
* path editing
* snapping

## Phase 6 — Robotics components

* track path
* junction
* gap
* spiral
* bridge
* obstacles
* markers
* start
* end

## Phase 7 — Saving/export

* autosave
* versions
* thumbnail
* SVG
* PNG
* PDF
* JSON

## Phase 8 — SaaS

* plans
* usage
* Stripe
* billing
* feature restrictions

## Phase 9 — Community

* public designs
* gallery
* likes
* reports

## Phase 10 — Admin

* users
* templates
* plans
* reports
* system controls

## Phase 11 — AI / MCP / integrations

* AI track generation
* AI assistance
* external tooling
* simulation integrations

---

# 147. IMPORTANT BUILD RULE

At the end of every phase:

1. Run the application.
2. Check console.
3. Test database.
4. Test authentication.
5. Test core interactions.
6. Fix errors.
7. Re-test.
8. Only then continue.

Never accumulate known errors.

---

# 148. NO FAKE IMPLEMENTATION RULE

If a feature cannot yet be completely implemented:

Do one of these:

A. Implement it properly.

B. Build the backend architecture and mark the UI “Coming Soon.”

C. Ask for missing configuration.

Never simulate success.

Never show fake payment success.

Never fake AI generation.

Never fake database saves.

Never claim deployment succeeded if it did not.

---

# 149. IMAGE GENERATION IN ANTIGRAVITY

Because Gemini/image-generation access is available in the development environment, use it intelligently to generate the marketing visuals needed by the project.

Create original graphics specifically for this product.

Example image prompt direction:

“Premium robotics competition workspace, professional line follower robot track geometry, clean black track on white engineering mat, subtle teal and emerald lighting, modern SaaS aesthetic, precise technical diagram feel, no text, no logos, wide cinematic composition.”

Also generate:

* robotics design workspace
* track template collage
* engineering grid illustration
* autonomous robot path visualization

Do not use AI-generated text inside images where text can be rendered in HTML.

HTML should handle real headings.

---

# 150. HOMEPAGE HERO VISUAL REQUIREMENT

The hero should visually resemble a professionally designed robotics track.

Show:

* black line
* sharp turns
* loop
* crossing
* start
* finish
* measurement markers
* subtle animated movement

Do not make the hero look like a generic dashboard.

---

# 151. NO GENERIC “AI SAAS” DESIGN

Avoid:

* purple gradient everywhere
* meaningless glowing blobs
* AI sparkles everywhere
* random robot illustrations
* generic startup wording
* “Revolutionize your workflow” nonsense

The product's identity should come from **robotics track design itself**.

---

# 152. TRUST SIGNALS

Homepage can include:

* professional templates
* precise dimensions
* export formats
* privacy/security messaging
* student/team use
* competition preparation

Do not fabricate logos of universities, robotics clubs or organizations.

Use “Built for robotics teams” rather than fake endorsements.

---

# 153. PAGE INVENTORY

Create at minimum:

Public:

`/`

`/about`

`/features`

`/templates`

`/templates/[slug]`

`/pricing`

`/blog`

`/blog/[slug]`

`/resources`

`/faq`

`/contact`

`/terms`

`/privacy`

`/cookies`

`/acceptable-use`

`/refund-policy`

`/security`

`/status`

`/designs`

`/designs/[slug]`

Auth:

`/login`

`/signup`

`/forgot-password`

`/reset-password`

`/verify-email`

`/auth/callback`

Application:

`/app`

`/app/new`

`/app/projects`

`/app/projects/[id]`

`/app/editor/[id]`

`/app/templates`

`/app/favorites`

`/app/folders`

`/app/community`

`/app/settings/profile`

`/app/settings/account`

`/app/settings/editor`

`/app/settings/security`

`/app/settings/billing`

Admin:

`/admin`

`/admin/users`

`/admin/projects`

`/admin/templates`

`/admin/plans`

`/admin/subscriptions`

`/admin/reports`

`/admin/contact`

`/admin/settings`

---

# 154. NAVIGATION LOGIC

Unauthenticated:

Home → Features → Templates → Pricing → Resources → Login → Start Designing

Authenticated:

Dashboard → Projects → Templates → Editor → Community → Settings

Admin:

Dashboard → Admin

---

# 155. DATABASE SECURITY REQUIREMENT

Every exposed table must be reviewed for RLS.

Do not finish the project with:

“RLS can be added later.”

It must exist from the beginning.

---

# 156. SUPABASE STORAGE SECURITY

Use private buckets for private designs/assets.

Use signed URLs when appropriate.

Never expose service-role access to browser code.

---

# 157. ENVIRONMENT MANAGEMENT

Create:

`.env.example`

`.gitignore`

Document:

local

staging

production

Never put real secrets in source control.

---

# 158. README

Create a professional README covering:

* product overview
* architecture
* local setup
* Supabase setup
* Google OAuth setup
* Stripe setup
* environment variables
* database migration
* seed data
* development
* tests
* production build
* deployment
* security notes
* architecture diagram
* roadmap

---

# 159. DESIGN FILE FORMAT

Create a versioned internal document schema.

Example concept:

```json
{
  "schemaVersion": 1,
  "canvas": {},
  "layers": [],
  "objects": [],
  "track": {},
  "metadata": {}
}
```

Never make future migration impossible.

---

# 160. OBJECT MODEL

Possible objects:

* line
* path
* curve
* rectangle
* circle
* text
* image
* trackSegment
* junction
* start
* finish
* obstacle
* bridge
* checkpoint
* measure
* group

Every object should have:

* id
* type
* transform
* style
* metadata
* layerId
* locked
* visible

---

# 161. FUTURE COLLABORATION

Design document model so real-time collaboration could eventually use:

* realtime presence
* operational transforms/CRDT-style model
* comments
* cursors

Do not implement full collaboration in v1 unless practical.

---

# 162. DESIGN EXPORT ARCHITECTURE

Separate:

`document model`

from:

`renderer`

from:

`exporters`

Therefore:

Canvas renderer

SVG renderer

PDF renderer

Webots exporter

can all consume the same semantic design document.

This is one of the most important architectural decisions.

---

# 163. CANVAS PERFORMANCE ARCHITECTURE

Avoid excessive React state updates per pointer movement.

Use editor-local state for rapid interaction.

Persist changes in batches.

Use immutable/versioned document snapshots where appropriate.

---

# 164. UNDO REDO

Every meaningful editor mutation should create an undoable action.

Examples:

Add object

Delete object

Move

Resize

Edit point

Change width

Group

Ungroup

Layer change

Avoid creating hundreds of undo states for a single continuous drag.

---

# 165. AUTOSAVE STRATEGY

Example:

* local changes immediately
* server save after short debounce
* force save on navigation
* force save before export
* periodic snapshot

Show “Saving…” status.

---

# 166. BROWSER REFRESH SAFETY

If the user has unsaved changes:

Do not lose them.

Attempt recovery.

If navigation happens:

warn only when necessary.

---

# 167. TEMPLATE EDITABILITY

Templates must produce editable objects.

Do not flatten templates into images.

A spiral template should remain an editable spiral/path.

A junction should remain editable.

---

# 168. DESIGN DUPLICATION

Use deep clone.

New project ID.

New ownership.

No accidental reference sharing.

---

# 169. EXPORT FILE NAMING

Use readable names.

Example:

`trackforge-spiral-challenge-v3.pdf`

`trackforge-competition-track.svg`

---

# 170. PRINTABLE ENGINEERING LABELS

Optional export settings:

* title
* author
* date
* dimensions
* line width
* scale
* notes

---

# 171. PROJECT METADATA

Allow:

Name

Description

Tags

Difficulty

Competition

Country/inspiration

Line width

Arena dimensions

Notes

---

# 172. COMMUNITY ATTRIBUTION

When using a public template:

show:

“Based on template by…”

Respect attribution fields.

Do not claim user created content they cloned.

---

# 173. COPYRIGHT

Add report process.

Do not provide tools for intentionally infringing copyrighted designs.

---

# 174. SUPPORT CENTER

Support page should include:

Documentation

FAQ

Contact

Bug reporting

Feature request

---

# 175. FEATURE REQUEST SYSTEM

Authenticated users:

Submit idea.

Vote on ideas.

Admin can:

planned

in progress

completed

declined

---

# 176. BUG REPORT SYSTEM

Allow:

Page

Description

Steps

Screenshot optional

Browser

Device

Project ID optionally

Never expose private project contents unnecessarily.

---

# 177. PRODUCT ROADMAP PAGE

Optional public roadmap.

Do not promise dates unless known.

---

# 178. LEGAL / PRODUCT LANGUAGE

Never state:

“100% accurate”

“official competition standard”

“guaranteed to win”

unless objectively supported.

Use:

“precision-oriented”

“competition-inspired”

“designed for”

---

# 179. FINAL QUALITY STANDARD

The final product should feel like someone could realistically sign up and say:

“I understand what this platform is.”

“I know how to start.”

“I can design something immediately.”

“I can create precise robotics geometry.”

“I can save my project.”

“I can return later.”

“I can export it.”

“I can upgrade if needed.”

“I can manage my account.”

“I trust the site.”

---

# 180. MOST IMPORTANT PRODUCT DIFFERENTIATOR

Do not lose the core idea.

This is NOT:

“Canva for engineers.”

It is specifically:

**A visual engineering workspace for designing robotics competition tracks.**

The core editor should know what a track is.

The system should eventually know:

* path
* width
* radius
* junction
* start
* finish
* obstacle
* bridge
* gap
* measurement
* arena
* difficulty

That domain intelligence is what separates this product from generic drawing tools.

---

# 181. FIRST IMPLEMENTATION PRIORITY

Do NOT immediately attempt every advanced feature.

First make the following completely excellent:

1. Homepage
2. Authentication
3. Dashboard
4. Blank editor
5. Line drawing
6. Bézier curve
7. Node editing
8. Selection
9. Zoom/pan
10. Grid
11. Measurements
12. Track width
13. Start/finish
14. Track components
15. Autosave
16. Project persistence
17. PNG/SVG export
18. Templates
19. Pricing architecture
20. Admin foundation
21. SEO
22. Security

Only after those are stable should you move to:

* advanced AI
* collaboration
* Webots generation
* marketplace
* complex simulation integrations

---

# 182. ANTIGRAVITY EXECUTION RULE

Do not dump a thousand files into the repository immediately.

Build incrementally.

After each major phase:

* run
* inspect
* test
* fix
* continue

Use the browser to actually inspect the UI.

Do not assume that a page “looks good” because the code compiles.

---

# 183. VISUAL QA

For every major public page:

Check:

Desktop 1440px

Desktop 1920px

Laptop 1366px

Tablet

Mobile 390px

Check:

* alignment
* whitespace
* typography
* buttons
* overflow
* animations
* accessibility
* contrast
* loading states

---

# 184. EDITOR QA

Actually perform:

* create project
* add line
* draw curve
* edit curve
* add junction
* add start
* add finish
* change width
* change scale
* measure
* save
* refresh
* reload
* export

Do not rely only on visual inspection.

---

# 185. SECURITY QA

Test:

Unauthenticated access to private project

Unauthorized project ID

Unauthorized folder

Unauthorized export

Unauthorized admin page

Subscription manipulation

Storage access

Role manipulation

API abuse

Large upload

Malformed SVG

Malformed JSON

Rate-limit behavior

---

# 186. FINAL DELIVERABLE

At the end, provide:

1. Running application.
2. Source code.
3. Database migrations.
4. Environment example.
5. README.
6. Security documentation.
7. Page map.
8. Database schema documentation.
9. Deployment instructions.
10. Known limitations.
11. Future roadmap.

---

# 187. CRITICAL INSTRUCTION TO THE BUILD AGENT

When a requirement is ambiguous, do not silently choose a destructive interpretation.

Prefer:

* extensible architecture
* reversible decisions
* configurable values
* documented assumptions

Do not hard-code competition-specific assumptions into the core engine.

The product must support many types of tracks.

---

# 188. RELATION TO OUR REAL LFR WORKFLOW

The platform should ultimately support the real-world workflow:

Reference Track

↓

Track Designer

↓

Precise Geometry

↓

Validation

↓

Export

↓

Webots Simulation

↓

Controller Testing

↓

Performance Analysis

↓

Track Refinement

↓

Real Robot

The track designer is therefore the source of truth for track geometry.

---

# 189. IMPORTANT FUTURE REQUIREMENT: GENERALIZATION

Never build logic like:

“If the user selects BUET track, use these coordinates.”

Do not build track-specific hacks into the editor.

Templates may contain coordinates.

The editor itself must remain generic.

---

# 190. BRAND IMPRESSION

The first 10 seconds matter.

When a first-time visitor enters:

They should immediately think:

“This is a serious robotics tool.”

Not:

“This looks like a student project.”

Use polished:

* spacing
* typography
* micro-interactions
* animation
* illustrations
* responsive layout
* copywriting
* trust signals

---

# 191. HOMEPAGE FINAL CTA

Example:

**Your next competition track starts here.**

Build it precisely.

Test the layout.

Export it.

Improve it.

Repeat.

Button:

**Start Designing Free**

Secondary:

**Explore Track Templates**

---

# 192. FINAL MESSAGE FOR IMPLEMENTATION AGENT

You are building a real product, not a visual prototype.

Think like:

* a SaaS company
* a graphics-editor company
* a robotics software company
* a security team
* a UX team
* a startup product team

Every visible feature must have a real underlying implementation or must be explicitly labelled as coming soon.

Make the system maintainable.

Make the editor extensible.

Make the database secure.

Make the UI delightful.

Make the product understandable.

Make the track model semantic.

Make the website fast.

Make it accessible.

Make it visually memorable.

Make it usable by a beginner.

Make it powerful enough for an advanced robotics competitor.

Do not sacrifice architecture for visual polish.

Do not sacrifice usability for technical complexity.

Do not sacrifice security for convenience.

Do not sacrifice performance for decorative effects.

Build it as a platform that can grow for years.

Start with architecture and foundation.

Then implement the product phase by phase.

Do not stop at a homepage.

Do not stop at a dashboard.

Do not stop at a fake editor.

Continue until the core product workflow is genuinely functional:

**SIGN UP → CREATE TRACK → DESIGN → SAVE → REOPEN → EDIT → VALIDATE → EXPORT → MANAGE PROJECT → MANAGE ACCOUNT**

Then continue with:

**TEMPLATES → COMMUNITY → BILLING → ADMIN → ADVANCED TRACK ENGINE → AI → SIMULATION INTEGRATION**

The final result should feel like a serious product that could become the definitive online workspace for robotics track design.
