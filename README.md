<p align="center">
  <img src="public/images/og-default.png" alt="TrackForge — Professional Robotics Track Designer" width="800" />
</p>

<h1 align="center">🏁 TrackForge</h1>

<p align="center">
  <strong>Design. Simulate. Compete.</strong><br/>
  The professional online track designer for robotics teams, clubs, and competition organizers.
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#tech-stack">Tech Stack</a> •
  <a href="#getting-started">Getting Started</a> •
  <a href="#project-structure">Project Structure</a> •
  <a href="#database">Database</a> •
  <a href="#api-routes">API Routes</a> •
  <a href="#editor-architecture">Editor</a> •
  <a href="#roadmap">Roadmap</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Astro-7.0-purple?logo=astro" alt="Astro" />
  <img src="https://img.shields.io/badge/React-19-blue?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Supabase-Auth%20%2B%20DB-green?logo=supabase" alt="Supabase" />
  <img src="https://img.shields.io/badge/Fabric.js-6.0-orange" alt="Fabric.js" />
  <img src="https://img.shields.io/badge/Tailwind-4.0-cyan?logo=tailwindcss" alt="Tailwind" />
  <img src="https://img.shields.io/badge/TypeScript-100%25-blue?logo=typescript" alt="TypeScript" />
</p>

---

## 🎯 What is TrackForge?

TrackForge is a **production-grade SaaS platform** for designing robotics competition tracks — including Line Follower Robot (LFR), maze, autonomous, and obstacle avoidance tracks.

Unlike generic drawing tools, TrackForge understands **what a track is**: paths with real-world dimensions, junctions, obstacles, checkpoints, and competition-specific elements. It's designed for:

- 🤖 **Individual robotics enthusiasts**
- 🎓 **University robotics clubs & school teams**
- 🏆 **Competition organizers & judges**
- 📚 **STEM education programs**
- 🔬 **Research labs & professional teams**
- 🎯 **LFR manufacturers & trainers**

---

## ✨ Features

### 🌐 Public Website (10 pages)
| Page | Description |
|------|-------------|
| **Homepage** | Hero, feature showcase, pricing, FAQ, CTA sections |
| **Features** | 6 categories × 4 features = 24 detailed feature cards |
| **Pricing** | 4-tier comparison (Free / Basic $9 / Pro $29 / Team $49) |
| **Templates** | Public template gallery with difficulty badges |
| **About** | Mission, problem/solution, team values, roadmap |
| **Contact** | Functional form → Supabase + server API |
| **FAQ** | 5 categories with collapsible items |
| **Terms** | Full Terms of Service |
| **Privacy** | Full Privacy Policy |
| **404** | Custom robotics-themed error page |

### 🖥️ App Dashboard (6 pages)
| Page | Description |
|------|-------------|
| **Dashboard** | Stats cards, quick actions, recent projects grid |
| **Projects** | Search, filter by status, sort, card grid, favorites |
| **Templates** | Category tabs, one-click project creation |
| **Community** | Search, sort (likes/uses/newest), designer attribution |
| **Settings** | Profile editing, display name, theme, danger zone |
| **History** | Version timeline with restore functionality |

### ✏️ Track Editor (Fabric.js + React + Zustand)
- **10 Drawing Tools**: Select, Hand/Pan, Pen, Line, Arc, Rectangle, Circle, Text, Measure, Eraser
- **Properties Panel**: Live position/size/rotation/stroke/fill editing
- **Layers Panel**: Object reordering, selection, visibility toggle
- **Track Components Panel**: 13 pre-built robotics elements in 4 categories
- **Command Palette**: Ctrl+K with 40+ commands across 8 categories
- **Undo/Redo**: 50-state history stack with Zustand
- **Smart Zoom**: Mouse wheel zoom (0.1x–8x) centered on cursor
- **Grid System**: Configurable grid with snap, rulers, and unit conversion
- **Autosave**: 2-second debounce to Supabase
- **Keyboard Shortcuts**: 25+ shortcuts for all operations

### 🧩 Smart Track Components
| Component | Description |
|-----------|-------------|
| Straight | Horizontal/vertical/angled line segments |
| Arc | 90°/180° curved sections |
| S-Curve | Smooth serpentine sections |
| U-Turn | Half-circle turns (left/right) |
| T-Junction | T-shaped intersections |
| Y-Junction | Fork/branch sections |
| X-Crossing | Four-way crossings |
| Start Zone | Green start position marker |
| Finish Zone | Red finish line marker |
| Checkpoint | Mid-track checkpoint markers |
| Gap | Track gap/break sections |

### 📦 Canvas Operations
- Copy/Paste, Duplicate, Delete, Select All
- Group/Ungroup objects
- Lock/Unlock movement
- Show/Hide toggle
- Flip Horizontal/Vertical
- Rotate by degrees
- Z-ordering (Bring to Front/Back, Forward/Backward)
- 6-direction Alignment (Left, Center, Right, Top, Middle, Bottom)
- Horizontal/Vertical distribution

### 📤 Export System
| Format | Features |
|--------|----------|
| **PNG** | 1x, 2x, 4x resolution multiplier |
| **SVG** | Editable vector with viewBox |
| **JSON** | `.trackforge.json` with metadata, re-importable |
| **PDF** | Via browser print dialog with layout |

### 🔐 Authentication
- Email/password with verification
- Google OAuth one-click sign-in
- Forgot password → email reset → callback → reset page
- PKCE auth flow
- Client-side auth guard utilities

### 🔒 Track Validation
- Missing start/finish marker detection
- Out-of-bounds object warnings
- Minimum turn radius violations
- Complexity scoring (0–100)

### 💳 Stripe Integration (Architecture Ready)
- Checkout session creation API
- Webhook handler (subscription lifecycle)
- Plan lookup from Supabase
- Graceful degradation when unconfigured

### 🔔 Notifications
- React notification bell with dropdown
- Unread count badge
- Mark as read / Mark all read
- Time-ago formatting

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Framework** | [Astro 7](https://astro.build) (Static + SSR hybrid) |
| **UI Library** | [React 19](https://react.dev) |
| **Styling** | [Tailwind CSS 4](https://tailwindcss.com) (Vite plugin) |
| **Canvas** | [Fabric.js 6](http://fabricjs.com) |
| **State** | [Zustand](https://zustand.docs.pmnd.rs) |
| **Database** | [Supabase](https://supabase.com) (PostgreSQL + Auth + RLS) |
| **Payments** | [Stripe](https://stripe.com) (Checkout + Webhooks) |
| **Deployment** | Node.js adapter (standalone) |
| **Language** | TypeScript (100%) |

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- npm or pnpm
- A [Supabase](https://supabase.com) project

### Setup

```bash
# Clone the repository
git clone https://github.com/Kangaeruhito14/LFR_Track_Designer.git
cd LFR_Track_Designer

# Install dependencies
npm install

# Copy environment variables
cp .env.example .env

# Configure your .env with Supabase credentials:
# PUBLIC_SUPABASE_URL=https://your-project.supabase.co
# PUBLIC_SUPABASE_ANON_KEY=your-anon-key
# SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Start development server
npm run dev
```

### Build

```bash
npm run build
node dist/server/entry.mjs
```

---

## 📁 Project Structure

```
src/
├── components/           # Shared UI components
│   ├── Navbar.astro        # Glassmorphic navigation
│   ├── Footer.astro        # Multi-column footer
│   └── NotificationBell.tsx # React notification dropdown
├── config/
│   └── brand.ts            # Brand configuration system
├── editor/               # Track editor modules (9 files)
│   ├── TrackEditor.tsx     # Main Fabric.js editor (~600 LOC)
│   ├── store.ts            # Zustand state management
│   ├── components.ts       # Smart track component builders
│   ├── operations.ts       # Copy/paste/group/align/distribute
│   ├── CommandPalette.tsx  # Ctrl+K command search
│   ├── TrackComponentsPanel.tsx # Drag-drop components sidebar
│   ├── export.ts           # PNG/SVG/JSON/PDF export
│   ├── validator.ts        # Track validation engine
│   ├── grid.ts             # Grid/ruler/snap/unit system
│   └── shortcuts.ts        # Keyboard shortcuts reference
├── layouts/
│   ├── BaseLayout.astro    # Public page layout
│   └── AppLayout.astro     # Dashboard sidebar layout
├── lib/
│   ├── supabase.ts         # Browser Supabase client
│   ├── supabase-server.ts  # Admin Supabase client
│   └── auth.ts             # Auth guard utilities
├── pages/
│   ├── index.astro         # Homepage
│   ├── about.astro         # About page
│   ├── features.astro      # Features page
│   ├── pricing.astro       # Pricing page
│   ├── templates.astro     # Public templates
│   ├── contact.astro       # Contact form
│   ├── faq.astro           # FAQ page
│   ├── terms.astro         # Terms of Service
│   ├── privacy.astro       # Privacy Policy
│   ├── login.astro         # Login with Google OAuth
│   ├── signup.astro        # Registration
│   ├── forgot-password.astro
│   ├── reset-password.astro
│   ├── 404.astro           # Custom error page
│   ├── auth/callback.astro # OAuth callback handler
│   ├── app/                # Dashboard (6 pages)
│   │   ├── index.astro       # Dashboard
│   │   ├── projects.astro    # Projects grid
│   │   ├── templates.astro   # Template gallery
│   │   ├── community.astro   # Community designs
│   │   ├── settings.astro    # User settings
│   │   ├── history.astro     # Version history
│   │   └── editor/[...slug].astro  # SSR editor
│   └── api/                # Server API routes
│       ├── contact.ts        # Contact form handler
│       ├── projects.ts       # Duplicate & publish
│       └── stripe/
│           ├── checkout.ts   # Checkout sessions
│           └── webhook.ts    # Subscription lifecycle
└── middleware.ts           # SSR route protection
```

---

## 🗄️ Database

### 19 Tables with Row Level Security

| Table | Purpose | RLS |
|-------|---------|-----|
| `profiles` | User profiles (auto-created) | ✅ |
| `workspaces` | Team workspaces | ✅ |
| `workspace_members` | Workspace roles | ✅ |
| `folders` | Project folder hierarchy | ✅ |
| `projects` | Track designs (JSON + metadata) | ✅ |
| `project_versions` | Design version history | ✅ |
| `template_categories` | 4 categories | ✅ |
| `templates` | 6 starter templates | ✅ |
| `project_shares` | Sharing permissions | ✅ |
| `public_designs` | Community gallery | ✅ |
| `likes` | Design likes | ✅ |
| `reports` | Content moderation | ✅ |
| `plans` | 4 pricing tiers | ✅ |
| `subscriptions` | User subscriptions | ✅ |
| `notifications` | In-app notifications | ✅ |
| `contact_messages` | Contact form data | ✅ |
| `audit_logs` | Security audit trail | ✅ |
| `feature_flags` | Feature toggles | ✅ |
| `assets` | File metadata | ✅ |

### Seeded Data
- **4 template categories**: Beginner, Intermediate, Advanced, Competition
- **6 starter templates**: Simple Loop → Competition Standard
- **4 pricing plans**: Free ($0), Basic ($9), Pro ($29), Team ($49)

---

## 🔌 API Routes

| Method | Route | Purpose |
|--------|-------|---------|
| `POST` | `/api/contact` | Contact form submission |
| `POST` | `/api/projects` | Duplicate & publish projects |
| `POST` | `/api/stripe/checkout` | Create checkout sessions |
| `POST` | `/api/stripe/webhook` | Subscription lifecycle events |

---

## ✏️ Editor Architecture

```
┌─────────────────────────────────────────────────┐
│ TrackEditor.tsx (Main Component)                │
│  ├─ Zustand Store (store.ts)                    │
│  │   ├─ Tool state, zoom, grid toggle           │
│  │   ├─ Undo/redo history (50 states)           │
│  │   └─ Project metadata                        │
│  ├─ Toolbar (10 tools + keyboard shortcuts)     │
│  ├─ Canvas (Fabric.js 6)                        │
│  │   ├─ Grid overlay                            │
│  │   ├─ Zoom (mouse wheel)                      │
│  │   └─ Object manipulation                     │
│  ├─ Properties Panel                            │
│  ├─ Layers Panel                                │
│  ├─ Track Components Panel                      │
│  ├─ Command Palette (Ctrl+K)                    │
│  └─ Status Bar                                  │
├─────────────────────────────────────────────────┤
│ Support Modules                                 │
│  ├─ operations.ts  (copy/paste/group/align)     │
│  ├─ components.ts  (track element factories)    │
│  ├─ export.ts      (PNG/SVG/JSON/PDF)           │
│  ├─ validator.ts   (track validation)           │
│  ├─ grid.ts        (grid/ruler/snap/units)      │
│  └─ shortcuts.ts   (keyboard shortcuts ref)     │
└─────────────────────────────────────────────────┘
```

---

## 📊 Project Stats

| Metric | Count |
|--------|-------|
| Total commits | 69 |
| Source files | 62 |
| Lines of code | 6,400+ |
| Pages | 26 |
| Editor modules | 9 |
| API routes | 4 |
| Database tables | 19 |
| Track components | 13 |
| Editor commands | 40+ |
| Keyboard shortcuts | 25+ |

---

## 🗺️ Roadmap

### ✅ Phase 1: Foundation (Complete)
- [x] Astro + React + Tailwind + TypeScript setup
- [x] 19-table database with RLS
- [x] Full public website (10 pages)
- [x] Authentication (email + Google OAuth)
- [x] App dashboard (6 pages)
- [x] Track editor with Fabric.js
- [x] Smart track components
- [x] Export system (PNG/SVG/JSON/PDF)
- [x] Track validation engine
- [x] Command palette
- [x] Version history
- [x] API routes (contact, projects, Stripe)

### 🔄 Phase 2: Enhancement (In Progress)
- [ ] Real-time collaborative editing
- [ ] AI-assisted track generation
- [ ] Template marketplace
- [ ] Advanced Bézier path editing
- [ ] Path node editing with handles

### 📋 Phase 3: Production
- [ ] Stripe payment activation
- [ ] Admin dashboard
- [ ] Usage analytics
- [ ] Content moderation system
- [ ] Mobile responsive editor
- [ ] PWA support

---

## 📄 License

This project is proprietary. All rights reserved.

---

<p align="center">
  Made with 💚 for the robotics community
</p>
