# Drift — Travel, Distilled

**Drift** is an Apple HIG & iOS 26 Liquid Glass swipe-based AI travel discovery app built for personal use and the *"AI-Native Learning"* project. Sign in with Google Mail, bring your own API keys (Gemini 3.5, DeepSeek, SerpApi, SearchApi, Apify), swipe through itineraries strictly within your budget, and open live airline booking handoffs and exact Airbnb/hotel listings.

---

## What's New in Drift v2

- **Animated Apple-Style Landing Gate & Google Mail Login**:
  - Bespoke animated `DriftLogo` compass emblem and restrained `.hero-mesh` landing page before entering the app.
  - Mandatory Google Mail authentication verified cryptographically with `google-auth-library` (`HttpOnly`, `SameSite=Lax` signed `drift_session` cookie).
  - Supports either server-side OAuth (`GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`) or pasting your own Google Cloud Web Client ID directly in the Landing Page Sign-In sheet.
  - All saved trips, learned taste signals, trip briefs, and BYOK keys are scoped per Google email in `localStorage`.
- **Bring Your Own API Key (BYOK) Vault (`Keys` Tab)**:
  - **AI Brains**: Gemini API Key (`gemini-3.5-flash-lite` with automatic model cascade fallback, resolving the legacy `gemini-2.5-flash` 404 for new users) and DeepSeek API Key.
  - **Live Flights & Exact Airbnb/Hotel Listings**: SerpApi (`google_flights` + `booking_token` checkout handoff, `airbnb`, `google_hotels`), SearchApi (`google_flights` + direct `airbnb.com/rooms/<id>` listings & photos), and optional Apify token — each with an instant **Test** verification button.
- **First-Start Key Setup & Account Deletion**:
  - New users are guided page by page to the keys the server does not already provide, with links and a key check. Every step can be skipped.
  - **Profile → Settings → Delete Account** signs out and deletes that person's data from the current browser. Drift stores no account data on its server.
- **A to B with Stopover (Search tab)**:
  - Compares the normal round trip with trips that stop for a few days on the way, on one multi-city ticket or separate tickets, including the cost of the extra nights.
  - Uses at most 14 provider searches per comparison. Prices come only from SerpApi or SearchApi; the AI only describes the cities. Offline demo prices are labelled as such.
- **Verified City Photography**:
  - Replaced static placeholder URLs with live Wikipedia/Wikimedia Commons REST API city photography (`fetchVerifiedCityPhoto`) plus real Airbnb/Google Hotels property photo galleries and editorial SVG fallbacks.
- **Strict S0 Budget Gate**:
  - Flight, stay, and optional activity caps enforce `estimatedTotal <= totalBudget` (`budgetDelta >= 0`) across both live search enrichment and offline demo mode.
- **True iOS 26 Liquid Glass Navigation**:
  - Floating morphing Liquid Glass top navigation dock on desktop and bottom floating Liquid Glass dock on mobile, strictly following `dickwu/apple-design-skill` two-layer Liquid Glass rules and `>= 4.5:1` WCAG AA contrast in Light & Dark modes.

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

# AI Models (or enter per-user in the in-app Keys tab)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-flash
TAVILY_API_KEY=

# Live Fares & Exact Listings (or enter per-user in the in-app Keys tab)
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
4. Otherwise, simply paste your `...apps.googleusercontent.com` Client ID directly inside the **Sign in with Google** setup drawer on the Drift landing page!

### Session Secret (`AUTH_SECRET`, required in production)
`AUTH_SECRET` signs the `drift_session` cookie, whichever sign-in method you use. Generate one and add it in **Vercel Dashboard → Project → Settings → Environment Variables** for Production and Preview, then redeploy:

```bash
openssl rand -base64 32
```

- **No secret set**: production rejects every session, disables sign-in, and shows a configuration error on the landing page and in the server logs.
- **Older deployments without `AUTH_SECRET`**: sessions are still signed with a key derived from `GOOGLE_CLIENT_SECRET` or `GEMINI_API_KEY`, with a warning in the server logs. This is deprecated; set `AUTH_SECRET`.
- Setting or changing `AUTH_SECRET` signs everyone out once.

### Adding API Keys (In-App BYOK or Vercel)
- **Fastest (In-App)**: Sign in with Google, open the **Keys** tab, paste your **Gemini**, **SerpApi**, or **SearchApi** key, click **Test**, then **Save Keys & Refresh Trips**.
- **Server-Wide (Vercel)**: Add `GEMINI_API_KEY`, `SERPAPI_API_KEY`, or `SEARCHAPI_API_KEY` in **Vercel Dashboard → Project → Settings → Environment Variables** and redeploy. Everyone who signs in then shares that key's searches. Leave the travel keys empty if each person should use their own.

---

## Expo, Offline Mode & Creation Land

- **Offline Safety Mode**: Append `/?demo=offline` or toggle **Offline Expo Mode** in **Settings** (`estimatedTotal <= totalBudget` with verified Wikimedia city imagery and pre-filled partner deep links).
- **iOS Safari PWA**: Open in Safari → **Share** → **Add to Home Screen** (`standalone`, `black-translucent`, `viewport-fit=cover`).
- **Creation Land Embedding**: `next.config.ts` sets `Content-Security-Policy: frame-ancestors *` without `X-Frame-Options` restrictions.
