# Drift: swipe your next trip

**Drift** is a swipe-based travel discovery app: swipe your next trip, with honest prices and no sign-up. Three questions (from where, when, what kind of trip) lead to a deck of built-in trips whose prices are labelled estimates. Google sign-in and your own API keys (Gemini, DeepSeek, SerpApi, SearchApi, Apify) are optional and add live prices, AI trip ideas and live stopover search. Built for personal use and the *"AI-Native Learning"* project.

---

## What Drift Does

- **No Wall, No Keys**:
  - A visitor needs neither an account nor a key. The built-in trips run on the device and call no route that needs a session.
  - Saved trips, taste, trip settings and keys are stored only in the browser (`localStorage`), never on a server.
- **Optional Sign-In and Keys (Profile → Advanced)**:
  - Google sign-in is verified with `google-auth-library` (`HttpOnly`, `SameSite=Lax` signed `drift_session` cookie, valid for 7 days). It works with server-side OAuth (`GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`) or with a Google Web Client ID pasted into Advanced.
  - Every account has its own data, stored under its email. A visitor's data is stored without an email. After signing in, Drift asks before it adds a visitor's trips to the account, because on a shared computer they may be someone else's.
  - Signing out hides the account's data until the same person signs in again. **Profile → Settings → Your Data** deletes the data of the account, or of the visitor, from this browser.
  - **AI trip ideas**: a Gemini or DeepSeek key. **Live flight and stay prices**: a SerpApi or SearchApi key, and optionally an Apify token. Each key has a **Test** button.
- **The Deck**:
  - One photo, one place, one price range and one reason per card. Everything else is in the detail view.
  - Swipe, press Pass and Save, or use the arrow keys: left passes, right saves, up opens the details, down undoes the last swipe.
  - The reason only repeats what is known: the kind of trip asked for, saved trips, the budget, and the estimated flight time.
- **A to B with Stopover (search settings → Add a stopover)**:
  - Compares the normal round trip with trips that stop for a few days on the way, on one multi-city ticket or separate tickets, including the cost of the extra nights.
  - Uses at most 14 provider searches per comparison. Live prices come only from SerpApi or SearchApi; the AI only describes the cities. Without a key the comparison uses estimates and says so.
- **Destination catalogue**: 73 built-in places in `src/data/destinations/`, each with a day plan, good months, a downside and a credited Wikimedia Commons photo. Months, typical prices and downsides are our own assumptions.
- **Verified City Photography**:
  - Replaced static placeholder URLs with live Wikipedia/Wikimedia Commons REST API city photography (`fetchVerifiedCityPhoto`) plus real Airbnb/Google Hotels property photo galleries and editorial SVG fallbacks.
- **Optional, Honest Budget**:
  - A budget filters and ranks trips. It never sets a price, and Drift says so when nothing fits. Without one, budgets are not mentioned.
- **A Look of Its Own**:
  - The interface is ink on paper and square-edged. Colour comes from the place on screen, and the room takes on the next place's colour as a card is dragged.
  - One typeface, [Archivo](https://fonts.google.com/specimen/Archivo) (SIL Open Font License, self-hosted through `next/font`), whose width axis stretches each place name across its poster.
  - All tokens are in `src/app/globals.css`. `tests/look.test.ts` checks that text stays at `>= 4.5:1` on every place colour, light and dark.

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

# AI Models (or enter per-user in Profile → Advanced)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-flash
TAVILY_API_KEY=

# Live Flight & Stay Prices (or enter per-user in Profile → Advanced)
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
4. Otherwise, simply paste your `...apps.googleusercontent.com` Client ID in **Profile → Advanced → Set Up Sign-In**.

### Session Secret (`AUTH_SECRET`, required in production)
`AUTH_SECRET` signs the `drift_session` cookie, whichever sign-in method you use. Generate one and add it in **Vercel Dashboard → Project → Settings → Environment Variables** for Production and Preview, then redeploy:

```bash
openssl rand -base64 32
```

- **No secret set**: production rejects every session, disables sign-in, and shows a configuration error in Profile → Advanced and in the server logs.
- **Older deployments without `AUTH_SECRET`**: sessions are still signed with a key derived from `GOOGLE_CLIENT_SECRET` or `GEMINI_API_KEY`, with a warning in the server logs. This is deprecated; set `AUTH_SECRET`.
- Setting or changing `AUTH_SECRET` signs everyone out once.

### Adding API Keys (In-App BYOK or Vercel)
- **Fastest (In-App)**: Open **Profile → Advanced**, sign in with Google, paste your **Gemini**, **SerpApi**, or **SearchApi** key, click **Test**, then **Save Keys & Refresh Trips**.
- **Server-Wide (Vercel)**: Add `GEMINI_API_KEY`, `SERPAPI_API_KEY`, or `SEARCHAPI_API_KEY` in **Vercel Dashboard → Project → Settings → Environment Variables** and redeploy. Everyone who signs in then shares that key's searches. Leave the travel keys empty if each person should use their own.

---

## Expo, Offline Mode & Creation Land

- **Built-In Trips Only**: Append `/?demo=offline`, or switch it on in **Profile → Advanced** when signed in, to search without using any key.
- **iOS Safari PWA**: Open in Safari → **Share** → **Add to Home Screen** (`standalone`, `black-translucent`, `viewport-fit=cover`).
- **Creation Land Embedding**: `next.config.ts` sets `Content-Security-Policy: frame-ancestors *` without `X-Frame-Options` restrictions.
