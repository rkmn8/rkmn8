# RKMN8: Red Knights MC, Minnesota Chapter 8

The members-only app for the chapter. It's an installable web app (PWA) that works on iPhone and Android.

**What's in it**
- Ride calendar with a live countdown to the annual ride. Members can subscribe their phone calendar to it, or add single events.
- Dispatch: officer announcements that send a push notification to every member.
- Chat: posts with threaded replies.
- Photo gallery. Photos only appear after an officer approves them.
- Officers, member directory, and bylaws/documents.

**Stack**
- Front end: Vite + React + TypeScript, hosted on Netlify (deploys automatically on every push to `main`).
- Backend: Supabase project `rkmn8` (Postgres with row-level security, Auth with emailed 6-digit codes, Storage, Edge Functions).

## How access works
- Anyone can sign in with their email. New accounts start as **pending** and see nothing until an officer approves them (More → Approve & manage members).
- The club email `mn8@redknightsmc.com` becomes an officer automatically. Sign in with it first, then approve everyone else.
- Officers can post dispatches and events, approve photos, edit officer seats, upload documents and manage members.

## Local development
```bash
npm install
npm run dev        # with no .env.local this runs in demo mode with sample data
```
To develop against the real project, copy `.env.production` to `.env.local`.

## Backend
- `supabase/migrations/`: the database schema. These have been applied to the live project in order.
- `supabase/functions/notify`: sends push notifications. It generates its own key pair on first use and stores it in `push_keys`, a table only the server can read.
- `supabase/functions/calendar`: the private `.ics` feed members subscribe to. It's protected by a club token, which officers can reset from the Sync screen.

The Supabase URL and publishable key in `.env.production` are public by design. Never put the service-role key in this repo.

---

## Hi there 👋

<!--
**rkmn8/rkmn8** is a ✨ _special_ ✨ repository because its `README.md` (this file) appears on your GitHub profile.

Here are some ideas to get you started:

- 🔭 I’m currently working on ...
- 🌱 I’m currently learning ...
- 👯 I’m looking to collaborate on ...
- 🤔 I’m looking for help with ...
- 💬 Ask me about ...
- 📫 How to reach me: ...
- 😄 Pronouns: ...
- ⚡ Fun fact: ...
-->
