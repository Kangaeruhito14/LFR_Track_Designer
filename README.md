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
  <a href="#architecture">Architecture</a> •
  <a href="#roadmap">Roadmap</a>
</p>

---

## 🎯 What is TrackForge?

TrackForge is a **production-grade SaaS platform** for designing robotics competition tracks — including Line Follower Robot (LFR), maze, autonomous, and obstacle avoidance tracks.

Unlike generic drawing tools, TrackForge understands **what a track is**: paths with real-world dimensions, junctions, obstacles, checkpoints, and competition-specific elements. It's designed for:

- 🤖 **Individual robotics enthusiasts**
- 🎓 **University & school robotics clubs**
- 🏆 **Competition organizers**
- 📚 **STEM educators**
- 🔬 **Research labs**

## ✨ Features

### Core Editor
- **Fabric.js Canvas** — High-performance 2D canvas with zoom, pan, and infinite canvas
- **Drawing Tools** — Select, Pen (Bézier), Line, Arc, Rectangle, Circle, Text, Measure, Eraser
- **Node Editor** — Move, add, delete path nodes. Smooth/corner/symmetric handles
- **Keyboard Shortcuts** — Full shortcut system (V, H, P, L, A, T, M, Ctrl+Z, Ctrl+S, etc.)
- **Properties Panel** — Edit position, size, rotation, stroke, fill for any object
- **Layers Panel** — Manage object stacking order

### Track Intelligence
- **Real-World Dimensions** — mm, cm, meters, inches with exact measurements
- **Configurable Track Width** — Global or per-segment track line width
- **Grid & Snapping** — Configurable grid with snap-to-grid and snap-to-point
- **Smart Guides** — Alignment guides for center, edge, and spacing
- **Track Components** — Spirals, S-curves, junctions, gaps, bridges, checkpoints (roadmap)

### Project Management
- **Autosave** — Debounced saves with visual status (Saved/Saving/Unsaved/Offline)
- **Version History** — Automatic design snapshots (database-ready)
- **Folders** — Organize designs in nested folder hierarchy
- **Search & Filter** — Find projects by name, status, date
- **Favorites** — Star important projects

### Export
- **PNG Export** — High-resolution raster at 1x–8x resolution
- **SVG Export** — Editable vector output (roadmap)
- **PDF Export** — Print-ready with crop marks and dimensions (roadmap)
- **JSON Export** — Structured track data for simulation (roadmap)

### Authentication & Security
- **Email/Password** — Standard credential auth with email verification
- **Google OAuth** — One-click sign-in via Google
- **PKCE Flow** — Secure authentication using Proof Key for Code Exchange
- **Row Level Security** — All database tables protected with Supabase RLS policies
- **Secure Sessions** — Auto-refresh tokens with persistent sessions

### SaaS Features
- **4 Pricing Tiers** — Free, Basic ($9), Pro ($29), Team ($49)
- **Subscription Management** — Stripe integration architecture (roadmap)
- **Community Gallery** — Browse and share public track designs
- **Template Marketplace** — Start from pre-built competition layouts
- **Contact System** — Functional contact form stored in database

### SEO & Web
- **Full SEO** — Title tags, meta descriptions, Open Graph, Twitter Cards
- **Structured Data** — JSON-LD schema for WebApplication
- **Sitemap** — Auto-generated XML sitemap (excludes app/auth routes)
- **Responsive** — Mobile-first design across all pages
- **Dark Mode** — Full dark theme with light mode toggle
- **Accessibility** — Focus visible, reduced motion, semantic HTML, ARIA labels

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Framework** | [Astro 7](https://astro.build) — Static + SSR hybrid |
| **UI Library** | [React 19](https://react.dev) — Interactive editor components |
| **Styling** | [Tailwind CSS 4](https://tailwindcss.com) — Utility-first CSS via Vite plugin |
| **Canvas Engine** | [Fabric.js 6](http://fabricjs.com) — 2D canvas with object model |
| **Database** | [Supabase](https://supabase.com) — PostgreSQL with RLS, Auth, Storage |
| **State** | [Zustand](https://zustand-demo.pmnd.rs) — Lightweight React state management |
| **Auth** | Supabase Auth — Email, Google OAuth, PKCE flow |
| **Payments** | Stripe — Subscriptions, checkout, webhooks (planned) |
| **Deployment** | Node.js standalone — Adaptable to Vercel, Railway, etc. |

## 🚀 Getting Started

### Prerequisites

- **Node.js** ≥ 22.12.0
- **npm** ≥ 10.x
- **Supabase** project (or use existing credentials)

### Installation

```bash
# Clone the repository
git clone https://github.com/Kangaeruhito14/LFR_Track_Designer.git
cd LFR_Track_Designer

# Install dependencies
npm install

# Create environment file
cp .env.example .env
# Edit .env with your Supabase keys

# Start development server
npm run dev
```

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PUBLIC_SUPABASE_URL` | ✅ | Supabase project URL |
| `PUBLIC_SUPABASE_ANON_KEY` | ✅ | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Supabase service role key (never expose to frontend) |
| `PUBLIC_STRIPE_PUBLISHABLE_KEY` | ❌ | Stripe publishable key |
| `STRIPE_SECRET_KEY` | ❌ | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | ❌ | Stripe webhook signing secret |

## 📁 Project Structure

```
src/
├── components/           # Reusable Astro components
│   ├── Navbar.astro      # Glassmorphic navigation bar
│   └── Footer.astro      # Multi-column footer
├── config/
│   └── brand.ts          # Centralized brand config (colors, nav, plans)
├── editor/
│   └── TrackEditor.tsx   # Core Fabric.js React editor
├── layouts/
│   ├── BaseLayout.astro  # Public page layout (SEO, nav, footer)
│   └── AppLayout.astro   # Authenticated app layout (sidebar)
├── lib/
│   └── supabase.ts       # Supabase browser client
├── pages/
│   ├── index.astro       # Homepage (hero, features, pricing, FAQ)
│   ├── features.astro    # Feature showcase
│   ├── pricing.astro     # Plan comparison
│   ├── templates.astro   # Public template gallery
│   ├── about.astro       # Mission & values
│   ├── contact.astro     # Contact form (Supabase-backed)
│   ├── faq.astro         # Categorized FAQ
│   ├── terms.astro       # Terms of Service
│   ├── privacy.astro     # Privacy Policy
│   ├── login.astro       # Authentication
│   ├── signup.astro      # Registration
│   ├── forgot-password.astro
│   ├── 404.astro         # Custom error page
│   ├── auth/
│   │   └── callback.astro # OAuth redirect handler
│   └── app/
│       ├── index.astro   # Dashboard
│       ├── projects.astro # Project management
│       ├── templates.astro # Template browser
│       ├── community.astro # Public designs gallery
│       ├── settings.astro  # Profile & preferences
│       └── editor/
│           └── [...slug].astro # Canvas editor (SSR)
└── styles/
    └── global.css        # Design tokens, animations, themes
```

## 🗄️ Database

### Tables (19 total)

| Table | Purpose |
|-------|---------|
| `profiles` | User profiles (auto-created on signup) |
| `workspaces` | Team workspaces |
| `workspace_members` | Workspace membership & roles |
| `folders` | Project folder hierarchy |
| `projects` | Track design projects |
| `project_versions` | Design version history |
| `template_categories` | Template organization |
| `templates` | Pre-built track layouts |
| `project_shares` | Sharing with permission control |
| `public_designs` | Community-published tracks |
| `likes` | Community design likes |
| `reports` | Content reports & moderation |
| `plans` | SaaS subscription plans |
| `subscriptions` | User subscriptions |
| `notifications` | In-app notifications |
| `contact_messages` | Contact form submissions |
| `audit_logs` | Security audit trail |
| `feature_flags` | Feature toggle system |
| `assets` | Uploaded file metadata |

### Security

- **Row Level Security (RLS)** enabled on all 19 tables
- Users can only CRUD their own data
- Public reads for published templates, plans, and community designs
- Service role key required for admin operations

## 🏗️ Architecture

```
┌─────────────┐    ┌──────────────┐    ┌───────────────┐
│   Browser    │───▶│  Astro SSR   │───▶│   Supabase    │
│  (React +   │    │  + Static    │    │  (PostgreSQL  │
│  Fabric.js) │    │   Pages      │    │   + Auth +    │
│             │    │              │    │   Storage)    │
└─────────────┘    └──────────────┘    └───────────────┘
       │                                       │
       │           ┌──────────────┐            │
       └──────────▶│   Stripe     │◀───────────┘
                   │  (Payments)  │
                   └──────────────┘
```

- **Static pages** (homepage, features, pricing, etc.) are pre-rendered at build time
- **Editor route** is server-rendered (SSR) to support dynamic project IDs
- **Canvas operations** happen entirely client-side using Fabric.js
- **Data persistence** uses Supabase real-time API with autosave
- **Authentication** uses PKCE flow with session persistence

## 🗺️ Roadmap

### ✅ Phase 1 — Foundation (Complete)
- Astro project setup with React + Tailwind
- Supabase database schema (19 tables, RLS)
- Brand configuration & design system

### ✅ Phase 2 — Public Website (Complete)
- Homepage, Features, Pricing, About, Contact, FAQ
- Terms, Privacy, 404 pages
- SEO, sitemap, structured data

### ✅ Phase 3 — Authentication (Complete)
- Email/password + Google OAuth
- Login, Signup, Forgot Password, Callback
- Profile creation trigger

### ✅ Phase 4 — Dashboard (Complete)
- App layout with sidebar navigation
- Dashboard with stats & quick actions
- Projects, Templates, Community, Settings pages

### ✅ Phase 5 — Core Editor (Complete)
- Fabric.js canvas with drawing tools
- Properties & layers panels
- Zoom, pan, grid controls
- Autosave to Supabase
- PNG export

### 🔄 Phase 6 — Advanced Editor (In Progress)
- Track-specific smart components
- Node editing with Bézier handles
- Path operations (union, subtract)
- Undo/redo system
- SVG and PDF export

### 📋 Future Phases
- Stripe payment integration
- Version history UI
- Template creation & publishing
- Community features (likes, shares)
- AI-assisted track generation
- Webots simulation export
- Real-time collaboration
- Admin dashboard

## 📄 License

This project is proprietary. All rights reserved.

## 🤝 Contributing

Contributions are welcome! Please open an issue to discuss what you'd like to change before submitting a PR.

---

<p align="center">
  Built with ❤️ for the robotics community<br/>
  <strong>TrackForge</strong> — Design. Simulate. Compete.
</p>
