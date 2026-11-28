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
- **The roster is the invite list.** Officers manage it under More → Roster & invites, which includes home addresses (officers only). Anyone whose email is on the active roster is approved automatically the first time they sign in, and members with an office get officer rights.
- Members see everyone on the roster in the directory, without addresses. People who haven't signed in yet are marked "not on the app yet".
- Anyone not on the roster can still sign in, but stays **pending** until an officer approves them. Officers get a push alert when that happens.
- Invites: **Text invite** opens the officer's own Messages app with the invite filled in. **Email invite** is sent from the club address through Supabase (`invite-member` → `inviteUserByEmail`, using the "Invite user" template with a 6-digit code). If that email fails, the app offers a `mailto:` fallback.
- `mn8@redknightsmc.com` is always an officer.

## Membership applications
- Officers add a prospect (name and mobile) under More → Membership applications, and the app opens their Messages app with a personal link: `https://rkmn8.netlify.app/apply/<token>`. The link works for 60 days, and texting it again extends it.
- The public page needs no account. It shows an introduction to the chapter, the membership types, dues and the patch policy, plus contacts taken from the officer seats. The prospect fills out the application on their phone and signs with a finger, a typed name and an "I agree" checkbox. Their answers are saved on their phone until they submit.
- Submitting updates the prospect's name, phone and email from the form and alerts officers by push.
- **Only the President or Treasurer** can accept or reject (`decide_application`). Accepting adds the person to the roster, so they're approved automatically when they join the app, and saves the signed PDF ("Membership Application - First Last - date.pdf") to Officer documents.
- The President and Treasurer edit dues, fees, the introduction text, contacts, the text-message wording, membership types and form fields under Application setup. Each submitted application stores a snapshot of the form exactly as the applicant signed it.
- `supabase/functions/apply` (verify_jwt off: the token is the gate) is the only way prospects reach the database.

## Documents
- **Club information** (all members): bylaws and similar. Stored under `docs/club/`.
- **Officer documents** (officers only): approved applications and anything else private. Stored under `docs/officers/`, which storage rules keep from regular members.

## Push notifications
- Free Web Push using VAPID keys. The public key is in `.env.production`. The private key exists **only** as the Supabase Edge Function secret `VAPID_PRIVATE_KEY`.
- `send-push` alerts:
  - New dispatch → members
  - New event → members
  - New chat post → members who haven't muted chat
  - New pending sign-up → officers
  - Officers can also send directly to all members, to officers only, or to one member.
- On iPhone, push only works after **Add to Home Screen** (iOS 16.4+). The app shows iPhone users a how-to card.

## Local development
```bash
npm install
npm run dev        # with no .env.local this runs in demo mode with sample data
```
To develop against the real project, copy `.env.production` to `.env.local`.

## Backend
- `supabase/migrations/`: named `<version>_<name>.sql` to match the live project's migration history.
- `supabase/functions/send-push`: push alerts (needs the `VAPID_PRIVATE_KEY` secret).
- `supabase/functions/invite-member`: emails an invite to a roster member. Officers only.
- `supabase/functions/calendar`: the private `.ics` feed. It's protected by a club token, which officers can reset from the Sync screen.
- `supabase/functions/notify`: retired stub, replaced by `send-push`.

The Supabase URL, publishable key and VAPID *public* key in `.env.production` are public by design. Never commit the service-role key or the VAPID private key.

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
