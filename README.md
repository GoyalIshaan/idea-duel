# Idea Duel

Standalone Next.js app for adversarial topic exploration between a Generator agent and an Adversary agent.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Provider Keys

The app supports OpenAI, Anthropic, and Gemini providers. Browser-entered keys stay in local browser storage.

For a platform Gemini key, set this environment variable:

```bash
GEMINI_API_KEY=...
```

On Vercel, add it in Project Settings -> Environment Variables as `GEMINI_API_KEY` for Production, Preview, and Development.

## V1 Notes

- This app is standalone and does not import from the surrounding Shibuya workspace.
- Local profiles, sessions, conversations, and messages are stored in SQLite.
- On Vercel, SQLite defaults to `/tmp`, so account/history data is ephemeral until a hosted database is wired in.
- Active run state is in memory, so active streams are lost on server restart.
