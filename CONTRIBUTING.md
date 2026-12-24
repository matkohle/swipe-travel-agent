# Contributing to Drift

Welcome to the **AI-Native Learning** team repo! We use a clean `main` + `dev` + feature-branch workflow so 3–5 teammates can work in parallel without breaking production deployments.

---

## Branching Model

- **`main`** — Production branch. Every push/merge to `main` automatically deploys to **Vercel Production**. Never push directly to `main` during active team sprints; merge via Pull Request from `dev`.
- **`dev`** — Integration branch for team features. PRs from feature branches target `dev` and receive automatic **Vercel Preview URLs**.
- **`feat/<topic>` / `fix/<topic>`** — Short-lived working branches created off `dev`.

---

## Feature Branch Workflow

1. **Sync `dev` and create a branch:**
   ```bash
   git checkout dev
   git pull origin dev
   git checkout -b feat/my-feature
   ```

2. **Work within clear module boundaries** to minimize merge conflicts:
   - `src/types/travel.ts` — Shared Zod schemas & TS types (coordinate changes with the team first).
   - `src/lib/ai/`, `src/lib/search/`, `src/lib/booking/`, `src/app/api/` — Backend AI & booking routes.
   - `src/lib/preferences/`, `src/lib/demo/` — Client taste engine & offline demo trips.
   - `src/data/destinations/` — The built-in places, one file per region, with photo credits.
   - `src/components/`, `src/app/` — UI & screens.

3. **Run all quality checks before pushing:**
   ```bash
   npx tsc --noEmit
   npm run lint
   npm test
   npm run build
   node .agents/skills/apple-design/scripts/contrast.mjs src/app/globals.css --tokens .agents/skills/apple-design/references/tokens.md
   ```

4. **Commit & open a Pull Request:**
   ```bash
   git add <files>
   git commit -m "feat: concise description of change"
   git push -u origin feat/my-feature
   ```
   Open a PR on GitHub targeting `dev`, verify the Vercel Preview URL, and request at least 1 teammate review before merging.

---

## Security & Design Rules

- **Never commit secrets**: keep `.env` and `.env.local` untracked. Only `.env.example` belongs in Git.
- **Keep the poster look**: ink on paper, square edges, no glass, no shadows, no gradients, no pill around every fact. Colour comes only from a place, through the `.place` class and its `--place` colour. Use the tokens in `src/app/globals.css`.
- **Keep it usable**: touch targets of at least `44×44 px`, contrast of at least `4.5:1` in light and dark, nothing fixed on top of content, and a deck that fits a `375×667` screen without scrolling.
- **Respect `AGENTS.md`**: keep Next.js 16 conventions aligned with `node_modules/next/dist/docs/`.
