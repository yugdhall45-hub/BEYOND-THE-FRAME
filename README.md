# BEYOND THE FRAME

> *"Every picture has a different meaning to every person."*

**BEYOND THE FRAME** is an editorial photography community platform built around a simple, deeply human idea: a photograph is only half-finished until someone else looks at it. Photographers share everyday frames, unexpected captures, and quiet moments—and visitors share what *they* see and feel before the photographer reveals their own meaning.

## Tech Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Database & Auth:** Supabase (PostgreSQL + Row Level Security + Supabase Auth + Supabase Storage)
- **Built-in Local Persistence Fallback:** Built-in Node `node:sqlite` + scrypt auth + signed HTTP-only session cookies + persistent local media storage (`.data/uploads/`) so the entire platform runs end-to-end out of the box even before connecting a Supabase project.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Connecting Supabase (Production Mode)

1. Create a Supabase project and open the SQL Editor.
2. Execute `supabase/migrations/001_initial_schema.sql` to create all tables (`profiles`, `photographs`, `interpretations`, `comments`, `likes`, `follows`, `collections`, `collection_items`, `notifications`, `reports`), RLS policies, triggers, and Storage buckets (`photographs`, `avatars`).
3. Copy `.env.example` to `.env.local` and fill in your `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Restart the dev server—the app automatically switches from local SQLite mode to Supabase mode.

## Key Features

- **Editorial Homepage & Curated Feed:** Hero diptych, Featured Photographs of the Day, masonry gallery, and 3-step community manifesto.
- **Explore Archive (`/explore`):** Live search, 8 photography categories, Latest & Trending Perspectives sorting, and responsive masonry layout.
- **Photograph Detail (`/photographs/[id]`):** High-resolution exhibition frame with lightbox, original capture story, veiled/revealed photographer personal meaning, **"What Do You See In This Picture?"** interpretation composer with emotion tags, nested replies, likes, collections, sharing, edit/delete (owner-only), and moderation reporting.
- **Upload Studio (`/upload`):** Drag-and-drop image upload, aspect-ratio detection, capture prompt, optional veiled personal meaning, and privacy controls (`public`, `followers`, `private`).
- **Authentication & Profiles:** Registration with portrait upload, login, forgot-password recovery, profile editing, follow system, personal collections, and activity notifications (`/dashboard`).
