# Drift: swipe your next trip

**Drift** is a travel discovery app: scroll and swipe through trips near your budget, check the real flight and hotel prices, and plan the trip. Built for personal use and the *"AI-Native Learning"* project.

---

## What Drift Does

- **Google sign-in, data in the browser**:
  - Drift opens after signing in with Google (`google-auth-library`, signed `HttpOnly` cookie, 7 days). Trips, taste, settings and keys are stored per account in `localStorage`, never on a server.
  - Without signing in there is a quick look with three ideas, and links from Swipe together.
  - Until somebody chooses an airport, trips start at the closest one, from the rough place Vercel derives from the IP address, or else from the time zone.
- **Real prices without a key**:
  - Flights come from [Kiwi.com's public MCP server](https://www.kiwi.com/en/pages/mcp/), hotels and many Airbnb listings from [trivago's](https://mcp.trivago.com/docs). See `src/lib/search/open/`. Booking.com and Airbnb also open as searches with place, dates and guests filled in.
  - What nobody looked up is an estimate and is marked with "~". Both servers can fail or change; Drift then shows the estimate. Their pages state no rules for public apps, so ask both companies before using Drift commercially.
  - SerpApi, SearchApi or Apify keys are optional extra sources.
- **Trips follow the budget**: a larger budget leads to better stays and farther places, and a trip may go up to 10% over. The same trip with the same stay costs the same for every budget.
- **Discover, Search, Saved, Profile**: a feed with filters, a swipe deck, saved trips with a day plan and a calendar file, and what Drift has learned.
- **AI with your own Gemini or DeepSeek key**:
  - *Search*: the AI proposes places for dates, budget and taste. Real fares then decide which of them are shown (`src/lib/ai/exploreDestinations.ts`).
  - *Trip chat*: ask about a trip or change it, next to its details, from a search card or a saved trip. The AI can only choose among hotels and flights Drift has looked up (`src/lib/trip/chat.ts`).
- **Layover**: "I fly from A to B anyway, where could I stop?" Looks at every day in a window, at the cities where the cheapest flights change planes and at large airports on the way, and compares each stop with simply flying (`src/lib/layover/`). Several cities appear one after the other, each with different lengths of stay. The browser asks Kiwi.com itself, because a server shared by everybody gets far fewer answers; `/api/layovers` is the fallback. Kiwi.com gives out one answer every two to seven seconds, so every search is chosen to make a stop that works: one for first flights to all cities, then one per city for the days after landing, and one for single tickets with a long wait. A phone that locks itself pauses the search instead of ending it. Two separate tickets are marked as such.
- **Saved searches**: what a search or a price check found stays in this browser, per account, with its inputs and its time (`src/lib/preferences/savedSearches.ts`). Coming back shows it again. A new search only starts when somebody asks for it, and an interrupted one can be continued.
- **Reveal**: a trip as a few full-screen slides. With the *Reveal* switch in Search on, it plays before the details of each suggestion and before the layover results.
- **Wide screens**: from 1080 px on, Discover is a photo grid, Search shows the inputs, the card and its details side by side, layovers get a route map drawn from airport coordinates, and Saved compares what each trip costs. Phones keep their own layout.
- **Been there and Swipe together**: hide countries you know, or let a friend swipe the same places through a link.
- **Destination catalogue**: 73 built-in places in `src/data/destinations/`, each with a day plan, good months, a downside and a credited Wikimedia Commons photo. Months, typical prices and downsides are our own assumptions.

---

## Local Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables (Optional Server Defaults)

Copy `.env.example` to `.env.local` (never commit `.env.local`):

```bash
cp .env.example .env.local
```

```env
AI_PROVIDER=auto

# AI Models (or enter per-user in Profile → Keys)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-flash
TAVILY_API_KEY=

# Live Flight & Stay Prices (or enter per-user in Profile → Keys)
SERPAPI_API_KEY=
SEARCHAPI_API_KEY=
APIFY_API_TOKEN=

# Google Mail Sign-In
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
NEXT_PUBLIC_GOOGLE_CLIENT_ID=

# Signs the session cookie (required in production, optional locally)
AUTH_SECRET=
```

Without `AUTH_SECRET`, `npm run dev` signs sessions with `GOOGLE_CLIENT_SECRET` or `GEMINI_API_KEY` if one is set, and otherwise with a random secret, so restarting the server signs you out. A production build, including a local `npm run start`, needs a real secret.

### 3. Run & Verify Locally

```bash
npm run dev
```

Verification checks:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
node .agents/skills/apple-design/scripts/contrast.mjs src/app/globals.css --tokens .agents/skills/apple-design/references/tokens.md
```

---

## Google Cloud Sign-In & Vercel Setup

### Setting Up Google Mail Sign-In (30 seconds)
1. Open [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) and create an **OAuth 2.0 Client ID** (Web application).
2. Add your deployment origin (e.g., `https://swipe-travel-agent.vercel.app`) to **Authorized JavaScript origins**.
3. If using full server OAuth redirect, also add `https://swipe-travel-agent.vercel.app/api/auth/callback/google` to **Authorized redirect URIs** and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `AUTH_SECRET` in Vercel Environment Variables.
4. Otherwise, simply paste your `...apps.googleusercontent.com` Client ID in **the start page → Set up sign-in**.

### Session Secret (`AUTH_SECRET`, required in production)
`AUTH_SECRET` signs the `drift_session` cookie, whichever sign-in method you use. Generate one and add it in **Vercel Dashboard → Project → Settings → Environment Variables** for Production and Preview, then redeploy:

```bash
openssl rand -base64 32
```

- **No secret set**: production rejects every session, disables sign-in, and shows a configuration error on the start page and in the server logs.
- **Older deployments without `AUTH_SECRET`**: sessions are still signed with a key derived from `GOOGLE_CLIENT_SECRET` or `GEMINI_API_KEY`, with a warning in the server logs. This is deprecated; set `AUTH_SECRET`.
- Setting or changing `AUTH_SECRET` signs everyone out once.

### Keys on All Devices (optional)
People can store their own keys in their account, so that they are there on every device. Without this setup the switch stays hidden and keys stay in the browser.

1. Add **Upstash Redis** from the Vercel Marketplace and connect it to the project for Production. That sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
2. Add `KEY_VAULT_SECRET`, a random value of at least 32 characters, as a **Secret** for Production, and redeploy.

It also needs `GOOGLE_CLIENT_ID`, so that only sign-ins meant for this site count. Keys are encrypted with AES-256-GCM before they are stored (`src/lib/vault/`), under a name that does not show whose they are. Changing `KEY_VAULT_SECRET` makes stored keys unreadable, and people store them again.

### Adding API Keys (In-App BYOK or Vercel)
- **Fastest (In-App)**: Sign in, open **Profile → Keys**, paste your **Gemini** or **DeepSeek** key, click **Test**, then **Save Keys & Refresh Trips**.
- **Server-Wide (Vercel)**: Add `GEMINI_API_KEY`, `SERPAPI_API_KEY`, or `SEARCHAPI_API_KEY` in **Vercel Dashboard → Project → Settings → Environment Variables** and redeploy. Everyone who signs in then shares that key's searches. Leave the travel keys empty if each person should use their own.

---

## Expo, Offline Mode & Creation Land

- **Built-In Trips Only**: Append `/?demo=offline`, or switch it on in **Profile → Settings**, to use only the built-in list with estimates.
- **iOS Safari PWA**: Open in Safari → **Share** → **Add to Home Screen** (`standalone`, `black-translucent`, `viewport-fit=cover`).
- **Creation Land Embedding**: `next.config.ts` sets `Content-Security-Policy: frame-ancestors *` without `X-Frame-Options` restrictions.
