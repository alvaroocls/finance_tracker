# Finance Tracker

A personal financial planner built with React, TypeScript, Vite, Tailwind CSS and Supabase.

Features: multi-account balances, income/expense/transfer transactions, monthly budgets with
monitoring and alerts, dashboard with charts, reports with CSV export, and IDR formatting.

## Tech stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4
- Supabase (Postgres + Auth + Row Level Security)
- TanStack Query, React Hook Form, Zod, Recharts, Sonner

## Getting started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a Supabase project at https://supabase.com.

3. Open the SQL editor and run
   [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql). This creates the
   tables, row-level security policies, the balance view, and default categories per user.

4. Copy `.env.example` to `.env.local` and fill in your project credentials
   (Project Settings → API):

   ```bash
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

5. Start the dev server:

   ```bash
   npm run dev
   ```

6. Open the app, create an account, and sign in. New users automatically get a profile and
   default income/expense categories.

## Scripts

- `npm run dev` – start the dev server
- `npm run build` – type-check and build for production
- `npm run lint` – run ESLint
- `npm run preview` – preview the production build

## Deployment (free)

This is a static SPA; Supabase is the only backend. Any free static host works. The config for
Netlify (`netlify.toml`), Vercel (`vercel.json`) and Cloudflare Pages / Netlify (`public/_redirects`)
already handles client-side routing, so deep links like `/reports` work after a refresh.

1. Push this project to a GitHub repository (`.env.local` is gitignored and must not be committed).
2. Import the repository into a free host:
   - **Netlify**: New site → Import from Git. Build command `npm run build`, publish directory `dist`
     (prefilled by `netlify.toml`).
   - **Vercel**: Add New → Project → Import. Framework preset `Vite`, build command `npm run build`,
     output directory `dist` (rewrites come from `vercel.json`).
   - **Cloudflare Pages**: Create a project → Connect to Git → framework preset `Vite`, build command
     `npm run build`, output directory `dist`.
3. Add these environment variables in the host's dashboard and redeploy. They are baked into the
   bundle at build time:

   ```
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

4. In Supabase → Authentication → URL Configuration, set **Site URL** to your deployed URL (e.g.
   `https://your-app.netlify.app`) and add `https://your-app.netlify.app/**` to **Redirect URLs**.
   If email confirmation is enabled, confirmation links will use the Site URL.
5. Run `supabase/migrations/0001_init.sql` in your Supabase SQL editor if you have not already.

To deploy manually instead, run `npm run build` and upload the `dist` folder (including
`_redirects`) as a static site.

## Data model

- `profiles` – user profile (display name, currency)
- `accounts` – cash, bank, e-wallet and credit card accounts with opening balances
- `categories` – income/expense categories (defaults seeded per user)
- `transactions` – income, expense and transfer entries
- `budgets` – monthly amount per category or overall, with alert thresholds
- `account_balances` view – derives current balance from opening balance and transactions

Everything is protected by row-level security scoped to the authenticated user.
