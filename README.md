# Drift — AI Travel Discovery & Booking-Prep PWA

**Drift** is a swipe-based AI travel agent web application built for the *"AI-Native Learning"* university project. Users enter a concise trip brief, swipe right (Save) or left (Pass) on complete, bookable itineraries researched against live travel web sources, watch their client-side taste profile adapt in real time, and open directly bookable partner links for flights, stays, and optional activities.

---

## Key Features

- **Trip Brief Onboarding & Live Pill Bar**: Departure city/IATA autocomplete (60+ airports), total budget slider + numeric input (`EUR`, `USD`, `GBP`, `CNY`), Flexible vs. Exact Dates timeframe, 1–10 travelers, optional region & travel-style chips, an ON/OFF toggle for bookable activities, and a 1-click **Load Demo Brief** button.
- **Dual-Provider AI & Live Web Grounding**:
  - **Google Gemini (`@google/genai`)**: Native Grounding with Google Search (`google_search` tool) capturing real web chunks, source URLs, and check timestamps.
  - **DeepSeek (`openai` SDK)**: Live web retrieval via DeepSeek Search API (`POST /v1/tools/search`, with optional Tavily fallback) followed by structured JSON itinerary synthesis.
  - Unobtrusive **Settings** provider switcher allowing switching only between providers configured on the server, plus automatic safe fallback when keys are absent.
- **Deterministic Partner Deep Links**: Every flight, stay, and optional activity includes pre-filled outbound booking links (Google Flights, Skyscanner, Booking.com, Airbnb, GetYourGuide, Viator) plus verified direct search URLs when returned by grounding.
- **Anti-Hallucination & Honest Trade-Offs**: Every itinerary displays a 1-sentence **Honest Trade-Off**, price estimate source labels with check timestamps, and a clear disclaimer that no fares or reservations are held.
- **Real-Time Client Preference Learning (`localStorage`)**:
  - Tracks **S0 Hard Constraints** (never violated), **S1 Explicit Preferences**, and **S2 Learned Swipe Signals** (style, climate, pace, accommodation type, EMA budget split, pass feedback reasons, and excluded destinations).
  - Auto-prefetches the next batch of 4 trips (3 high-confidence matches + 1 labeled **Wildcard Pick**) when 2 cards remain.
  - **Taste Tab** displays swipe count, learning stage (`Warming up` → `Learning your taste` → `Tuned to you`), live strength bars, avoided traits, and a **Reset Learned Taste** control.
- **Apple HIG + Liquid Glass UI & iOS Safari PWA**:
  - Follows `dickwu/apple-design-skill` two-layer Liquid Glass model (translucency exclusively on floating chrome/navigation/controls; opaque semantic grouped surfaces on content cards), `>= 44×44 px` mobile touch targets, `>= 4.5:1` Light & Dark mode contrast, iOS safe areas, Framer Motion spring swipe gestures, and keyboard shortcuts (`←` Pass, `→` Save, `↑`/`Enter` Details).
- **Expo Offline Safety Mode (`?demo=offline`)**: Curated 12-destination fallback engine with dynamic date/currency/traveler scaling, full preference-learning adaptation, and live partner booking deep links if venue Wi-Fi or API quotas fail.

---

## Local Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env.local`):

```bash
cp .env.example .env.local
```

Set at least one AI provider key in `.env.local`:

```env
# "auto" | "gemini" | "deepseek" (auto prefers Gemini if both keys exist)
AI_PROVIDER=auto

# Google Gemini API (recommended default: gemini-2.5-flash)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash

# DeepSeek API (optional or primary)
DEEPSEEK_API_KEY=your_deepseek_api_key
DEEPSEEK_MODEL=deepseek-chat

# Optional Tavily fallback for DeepSeek web search
TAVILY_API_KEY=
```

> **Preview without API keys:** Even with empty keys, Drift starts cleanly and serves curated offline-ready itineraries with live partner booking links so UI and taste-learning flows remain testable.

### 3. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Verification Commands

```bash
npx tsc --noEmit
npm run lint
npm run build
node .agents/skills/apple-design/scripts/contrast.mjs src/app/globals.css --tokens .agents/skills/apple-design/references/tokens.md
```

---

## Deploying & Configuring Environment Variables on Vercel

1. Connect the GitHub repository in Vercel (pushes to `main` deploy to production; PRs generate preview deployments).
2. Add your secret API keys in **Vercel Dashboard → Project → Settings → Environment Variables** or via CLI:

```bash
vercel env add GEMINI_API_KEY production
vercel env add DEEPSEEK_API_KEY production
vercel env add AI_PROVIDER production
```

3. Trigger a redeploy (`vercel --prod` or push to `main`) so serverless functions pick up the updated environment variables.

---

## Expo & iOS Safari PWA Guide

### Offline Expo Safety Mode (`?demo=offline`)
If live expo Wi-Fi drops or an API quota is hit, open:

```text
https://<your-deployment-url>/?demo=offline
```

You can also toggle **Offline Expo Mode** at any time inside the in-app **Settings** sheet. Partner booking links remain fully functional with exact dates, airport codes, and guest counts.

### Installing on iPhone (Safari PWA)
1. Open the deployed URL in **Safari** on iOS.
2. Tap the **Share** button in the Safari toolbar.
3. Scroll down and tap **Add to Home Screen**.
4. Launch **Drift** from the Home Screen for standalone full-screen mode with `black-translucent` status bar and safe-area insets.

### Creation Land Embedding
`next.config.ts` sets `Content-Security-Policy: frame-ancestors *` without `X-Frame-Options` restrictions so the deployed app can be embedded or linked directly inside the university's Creation Land workspace.

---

## Architecture Overview

```text
src/
├── app/
│   ├── api/itineraries/route.ts   # POST Zod-validated itinerary generation
│   ├── api/providers/route.ts     # GET configured server AI providers
│   ├── globals.css                # Apple HIG tokens, Liquid Glass, contrast & motion rules
│   ├── layout.tsx                 # iOS PWA metadata & viewport-fit=cover
│   ├── manifest.ts                # Web App Manifest
│   └── page.tsx                   # Client entry orchestrating onboarding, tabs & sheets
├── components/                    # Apple HIG UI (AppShell, TripBriefForm, SwipeDeck, Sheets, Tabs)
├── lib/
│   ├── ai/                        # Gemini grounding, DeepSeek synthesis, provider router & prompts
│   ├── booking/links.ts           # Deterministic partner deep-link builder & date resolver
│   ├── constants/                 # Airports autocomplete list & curated imagery + SVG fallback
│   ├── demo/offlineData.ts        # 12-destination adaptive offline expo dataset
│   ├── preferences/               # localStorage persistence, taste learning engine & useTravelApp hook
│   └── search/liveSearch.ts       # DeepSeek Search API + Tavily fallback client
└── types/travel.ts                # Shared Zod schemas & TypeScript contracts
```
