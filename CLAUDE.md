# Recipe Book — Project Specification

## Project Overview

A recipe manager and meal planner for a few families. Each family has its own recipes, meal plan and notes, and can share recipes with the other families. Built as a web app, optimised for desktop use and comfortable mobile browsing. The app replaces a Notion-based recipe store and adds interactive cooking features and LLM-powered recipe import.

## Tech Stack

- **Framework:** Next.js (App Router) with TypeScript
- **UI:** React + Tailwind CSS
- **Database:** Postgres via [Neon](https://neon.tech/) with [Drizzle ORM](https://orm.drizzle.team/)
- **Hosting:** Vercel (free tier)
- **LLM:** DeepSeek (`DEEPSEEK_MODEL`, default `deepseek-flash`) via Vercel AI SDK
- **Auth:** NextAuth.js with credentials provider (email/password with bcrypt; users stored in Postgres)
- **Photos:** Vercel Blob

## Repository Structure

```
/
├── app/                        # Next.js App Router
│   ├── (auth)/                 # Login, invitation and password reset pages
│   ├── admin/                  # Users, families and invitations (admins only)
│   ├── recipes/                # Recipe management
│   │   ├── page.tsx            # Recipe list view
│   │   ├── new/page.tsx        # New recipe (manual or LLM import)
│   │   └── [id]/               # Detail and edit views
│   ├── plan/page.tsx           # Weekly meal plan (= meal history)
│   ├── grocery/page.tsx        # Grocery list builder
│   ├── notes/page.tsx          # Family notes
│   ├── settings/page.tsx       # User and family settings
│   └── api/                    # API routes
│       ├── auth/               # NextAuth endpoints
│       ├── admin/              # User, family and invitation management
│       ├── register/           # Registration with an invitation
│       ├── reset-password/     # New password with a reset link
│       ├── recipes/            # CRUD for recipes
│       ├── parse/              # LLM recipe parsing
│       ├── upload/             # Recipe photo upload
│       ├── meal-plan/          # Assign / clear meal slots
│       ├── grocery/            # Grocery list (LLM)
│       ├── notes/              # CRUD for notes
│       └── settings/           # User and family settings
├── components/
│   ├── recipes/                # Recipe-specific components
│   ├── meal-plan/              # Calendar and recipe picker
│   ├── grocery/                # Grocery list builder
│   └── notes/                  # Note list and editor
├── lib/
│   ├── actions/                # Server actions (data reads)
│   ├── db/                     # Drizzle schema and client
│   ├── llm/                    # DeepSeek integration
│   ├── search/                 # Recipe search engine and index (`npm test`)
│   ├── auth.ts                 # NextAuth configuration
│   ├── availability.ts         # Months in which a recipe can be prepared
│   ├── protein.ts              # Main protein of a recipe and its filters
│   ├── accounts.ts             # Registration and passwords
│   ├── admin.ts                # Admin operations
│   ├── rate-limit.ts           # Login throttling
│   ├── placeholder.ts          # Pictures drawn for recipes without a photo
│   ├── pantry.ts               # Staples listed separately on the grocery list
│   ├── photos.ts               # Recipe photo storage (Vercel Blob)
│   └── utils.ts                # Shared utilities
├── scripts/manage-users.ts     # CLI for users and families
├── proxy.ts                    # Requires login on all routes
└── CLAUDE.md
```

## Database Schema
@./agent_docs/database-schema.md

## Authentication & Authorization
@./agent_docs/auth.md

## Key Feature Specs
@./agent_docs/key-feature-specs.md

## Environment Variables
@./agent_docs/env-variables.md

## UI / UX Principles

- Clean, minimal design — no sidebars, no dashboards, just the content
- Mobile view: recipe detail must be readable one-handed (large text, tappable check-offs)
- Desktop view: wider layout with photo alongside ingredients/directions
- Neutral colour palette — food photos should be the visual focus
- No dark mode required for v1

## Deployment

- Vercel + Neon Postgres.
- `drizzle-kit push` for schema updates.
- Recipe photos in Vercel Blob.

## Notes for LLM

- Prefer server components for data fetching.
- Logic in `lib/`, thin API routes.
- JSON fields (`ingredients`, `tags`, `directions`) handled natively by Drizzle.
- Every page, API route and server action must check the session and scope queries by `session.user.familyId`.

### Browser testing

- **The local `DATABASE_URL` is the production database.** There is no separate test database, so every
  write, script and `drizzle-kit push` run locally affects real families.
- Log in with the test account: `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` in `.env`. It has its own family.
  Never test with, or change, another family's data.
- **Delete every test record you create** (recipes, photos, planned meals, notes) before finishing, and
  check that it is gone. If something can't be deleted, tell the user.
- Don't mark test recipes as shared, and use only existing tags: both are visible to the other families.
