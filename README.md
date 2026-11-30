# MADHUKALA — Festival Website and Growth Command Center

IIT BHU × RISA Labs Growth APM assignment, **Challenge A: Attendee Growth**.

Prepared by: **[Your name]**

|                                              |                                                      |
| -------------------------------------------- | ---------------------------------------------------- |
| Public festival site                         | https://madhukala-four-worlds-qc2q.vercel.app        |
| Growth Command Center (private, invite-only) | https://madhukala-four-worlds-qc2q.vercel.app/growth |
| Strategy deck                                | Three-slide PDF submitted alongside this repository  |

This repository holds two things:

1. **The public MADHUKALA website.** This is the scroll-driven festival site, and it is unchanged by the growth work apart from a privacy-safe visit counter.
2. **The Growth Command Center at `/growth`.** This is a private tool where the festival team tracks attendee growth. It has these parts:
   - a dashboard
   - campaign management with a validated CSV import
   - tasks
   - a budget in INR
   - a Gemini-powered AI Growth Analyst that reads the real data in the database

> **About the data.** All historical figures come from `Attendee Dataset.xlsx`, a **synthetic** "CampusFest 2025" dataset supplied with the assignment. It is **not** MADHUKALA history. It is used as the baseline because no real festival history exists.

---

## Contents

1. [Research](#1-research)
2. [Assumptions](#2-assumptions)
3. [Detailed calculations](#3-detailed-calculations)
4. [Data sources](#4-data-sources)
5. [Prioritisation framework](#5-prioritisation-framework)
6. [Setup instructions](#6-setup-instructions)
7. [How the Growth Command Center works](#7-how-the-growth-command-center-works)
8. [Tools used](#8-tools-used)
9. [Known limitations](#9-known-limitations)

---

## 1. Research

### 1.1 Why Mumbai (IIT Bombay, Powai)

| Factor                                                   | Evidence                                                                                                                                                                                                                                                                                                                                                                                                             | What it means for attendance                                                                                                      |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| A very large student catchment within commuting distance | The University of Mumbai reports **792 affiliated colleges** ([MU HRDC](https://hrdc.mu.ac.in/university.html)) and serves several hundred thousand students. Wikipedia gives over 549,000, and Times Higher Education gives more than 700,000 ([Wikipedia](https://en.wikipedia.com/wiki/Bombay_University), [THE](https://resouces-cms.prd.timeshighereducation.com/world-university-rankings/university-mumbai)). | Most demand can come from day visitors, so growth does not depend on hostel beds.                                                 |
| One of the densest college districts in India            | A 2019 report on AISHE data listed Mumbai first among districts, with 305 colleges ([Hindustan Times via PressReader](https://www.pressreader.com/india/hindustan-times-lucknow/20190923/282080573554311)). Maharashtra has about 36 colleges per lakh population ([Lokmat Times](https://www.lokmattimes.com/maharashtra/up-has-highest-number-of-colleges-in-country-followed-by-maharashtra-aishe-report/amp)).   | College partnerships and inter-college competitions, our two strongest channels in the baseline, can reach many campuses cheaply. |
| Mass transit that makes a same-day visit easy            | The suburban railway carried about **68 lakh passengers a day** on average in 2025-26 (Central Railway 38.70 lakh plus Western Railway 29.52 lakh) ([Free Press Journal](https://www.freepressjournal.in/mumbai/mumbai-suburban-rail-earns-more-despite-lower-ridership-post-pandemic-travel-shift)).                                                                                                                | Students from across the city can attend an evening event and go home.                                                            |
| Culture and sponsors                                     | Mumbai is home to the Hindi film, music, fashion and advertising industries. This is general knowledge, not a measured figure.                                                                                                                                                                                                                                                                                       | It supports the six-vertical programme and makes a sponsor-funded headline night realistic.                                       |

The public website's "Our City" section ("Born in Bombay. Made in Mumbai.") uses the same positioning.

### 1.2 What the baseline dataset says

The dataset is synthetic CampusFest 2025, and the snapshot is the end of 20 April 2025 (IST). All figures below were recomputed from the raw sheets.

- Channels that bring people who actually turn up are cheap. These are college partnerships, student referrals, organic search, community groups and campus ambassadors, with a show-up of 75 to 86%.
- Paid social and creator partners brought volume but only **50% show-up**. They also had the highest cost per verified attendee, at ₹274 and ₹337.
- The overall weak stage is **registration → verified attendee** (73.2%). About one in four registrants never arrived. That is why the strategy focuses on channels with high show-up, not on raw reach.

---

## 2. Assumptions

Every assumption is labelled, and none is presented as fact.

| #   | Assumption                                                                               | Why                                                          | Status                                                                                |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| A1  | CampusFest 2025 is a fair proxy baseline for a first MADHUKALA edition.                  | No real history exists.                                      | Synthetic data, so only an assumption                                                 |
| A2  | Show-up can rise from 73.2% to **76%** (target) and **78%** (stretch).                   | Spend shifts towards channels that showed 75 to 86% show-up. | Assumption, tracked weekly                                                            |
| A3  | **45%** of attendees are outstation and need a bed.                                      | Mumbai locals and day visitors from the region do not.       | Assumption                                                                            |
| A4  | Campus capacity is **6,000 extra beds** (two hostels × 3,000).                           | Planning figure from the brief.                              | **Unverified.** Stretch is released only after beds, food and security are confirmed. |
| A5  | Each strategy's cost per attendee is about **1.5×** its historical figure.               | Diminishing returns when a channel is scaled.                | Assumption                                                                            |
| A6  | Campaign-attributed figures are **recorded attribution**, not proven incremental impact. | The dataset has no control groups.                           | Limitation                                                                            |
| A7  | Headline artist fees are **sponsor-funded** and sit outside the marketing budget.        | Artist fees would otherwise exceed the whole marketing plan. | Assumption                                                                            |
| A8  | The ₹6,00,000 budget is a **proposal**, not approved funding.                            | No budget has been approved.                                 | Proposal                                                                              |

---

## 3. Detailed calculations

### 3.1 Baseline totals (CampusFest 2025, external people only, duplicate IDs removed)

| Metric                         |     Value | Calculation                                     |
| ------------------------------ | --------: | ----------------------------------------------- |
| Identified external people     |     3,625 | unique people with any recorded interest        |
| Unique registrations           |     2,800 | first registration per person                   |
| Verified attendees             |     2,050 | first admitted and verified check-in per person |
| Registration rate              |     77.2% | 2,800 ÷ 3,625                                   |
| **Show-up rate**               | **73.2%** | 2,050 ÷ 2,800                                   |
| Net recorded spend             | ₹2,74,000 | ledger debits minus credits                     |
| Cost per registration          |       ₹98 | 2,74,000 ÷ 2,800 = 97.9                         |
| **Cost per verified attendee** |  **₹134** | 2,74,000 ÷ 2,050 = 133.7                        |
| Planned budget (dataset)       | ₹3,00,000 | budget sheet                                    |

### 3.2 Funnel (platform-reported campaign metrics, all channels)

| Stage                 |     Count | Conversion from previous stage |
| --------------------- | --------: | -----------------------------: |
| Impressions           | 10,29,015 |                              — |
| Clicks                |    32,070 |                          3.12% |
| Landing-page sessions |    24,645 |                          76.8% |
| Registration starts   |     5,548 |                          22.5% |
| Unique registrations  |     2,800 |                          50.5% |
| Verified attendees    |     2,050 |                          73.2% |

The first four stages are platform-reported and the last two come from the festival's own records. Unique registrations and verified attendees are festival totals. Campaign-attributed results are a breakdown of those totals and are never added on top of them.

### 3.3 Channel performance (recorded attribution)

| Channel              | Registrations |   Verified attendees | Show-up |         Spend | Cost / registration | Cost / attendee | Verdict (rules in 5.3) |
| -------------------- | ------------: | -------------------: | ------: | ------------: | ------------------: | --------------: | ---------------------- |
| College partnerships |           450 |                  385 |   85.6% |       ₹31,000 |                 ₹69 |             ₹81 | Scale                  |
| Student referrals    |           350 |                  275 |   78.6% |       ₹19,000 |                 ₹54 |             ₹69 | Scale                  |
| Organic search       |           250 |                  195 |   78.0% |       ₹14,000 |                 ₹56 |             ₹72 | Scale                  |
| Community groups     |           200 |                  165 |   82.5% |       ₹16,000 |                 ₹80 |             ₹97 | Scale                  |
| Campus ambassadors   |           520 |                  390 |   75.0% |       ₹42,000 |                 ₹81 |            ₹108 | Scale                  |
| Paid social          |           680 |                  340 |   50.0% |       ₹93,000 |                ₹137 |            ₹274 | Change                 |
| Creator partners     |           350 |                  175 |   50.0% |       ₹59,000 |                ₹169 |            ₹337 | Stop                   |
| **Total**            |     **2,800** | **1,925 attributed** |         | **₹2,74,000** |                     |                 |                        |

Of the 2,050 verified attendees, 1,925 are attributed to a channel. The remaining 125 are festival-level attendees with no channel recorded, and they stay unattributed rather than being guessed.

### 3.4 Targets

| Metric                          | Baseline |    Target |   Stretch | Calculation                                                |
| ------------------------------- | -------: | --------: | --------: | ---------------------------------------------------------- |
| Unique registrations            |    2,800 |     5,300 |     6,400 | planned                                                    |
| Show-up rate                    |    73.2% |       76% |       78% | assumption A2                                              |
| **Verified attendees**          |    2,050 | **4,000** | **5,000** | 5,300 × 0.76 = 4,028 → 4,000. 6,400 × 0.78 = 4,992 → 5,000 |
| Beds needed                     |      n/a |     1,800 |     2,250 | 4,000 × 45% and 5,000 × 45% (assumption A3)                |
| Share of the 6,000 assumed beds |          |       30% |     37.5% | 1,800 ÷ 6,000 and 2,250 ÷ 6,000                            |

The target is 1.95× the baseline attendance. It relies on more colleges and six verticals, and on show-up rising because spend moves towards the high-show-up channels in 3.3.

### 3.5 Strategy plan and budget

| #   | Strategy                                                                      | Target attendees |                   Budget | Budget per target attendee |
| --- | ----------------------------------------------------------------------------- | ---------------: | -----------------------: | -------------------------: |
| 1   | Inter-college competitions in all six verticals, through college partnerships |            1,100 |                ₹1,50,000 |                       ₹136 |
| 2   | Student referral rewards (priority entry, merch)                              |              750 |                  ₹90,000 |                       ₹120 |
| 3   | Campus ambassadors at nearby colleges and PG/PhD cohorts                      |              800 |                ₹1,20,000 |                       ₹150 |
| 4   | Sponsor-funded headline night (artist and stand-up) with brand stalls         |              500 | ₹60,000 (promotion only) |                       ₹120 |
| 5   | Instagram reels and creators, retargeting registrants only (capped test)      |              500 |                ₹1,00,000 |                       ₹200 |
| —   | Organic search and community groups (no new spend)                            |              350 |                        — |                          — |
| —   | Reserve, released only to tests that meet the scale rule                      |                — |                  ₹80,000 |                          — |
|     | **Total**                                                                     |        **4,000** |            **₹6,00,000** |                   **₹150** |

The arithmetic checks out:

- Attendees: 1,100 + 750 + 800 + 500 + 500 + 350 = **4,000**.
- Budget: ₹1.5L + ₹0.9L + ₹1.2L + ₹0.6L + ₹1.0L = ₹5.2L, plus the ₹0.8L reserve = **₹6.0L**.
- ₹6,00,000 ÷ 4,000 = **₹150 per attendee**, against the ₹134 baseline. The difference allows for diminishing returns (assumption A5).

### 3.6 Projection used on the dashboard

```
run rate          = unique registrations in the last 14 days with data ÷ 14
projected regs    = registrations so far + run rate × days left to the target end date
projected attend. = projected regs × observed show-up (verified ÷ registrations)
```

Once the target period has ended, the projection is marked **final** and equals the recorded actuals. The projection is a straight-line estimate, not a forecast model.

---

## 4. Data sources

| Source                                                                                                                                                                                                                  | Used for                                                | Notes                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `Attendee Dataset.xlsx` (assignment, synthetic CampusFest 2025)                                                                                                                                                         | Baseline, channel performance, the seed data in the app | Loaded by `docs/growth-command-center/sql/0007_growth_seed_campusfest_dataset.sql`. The original file is not modified. |
| [University of Mumbai — HRDC](https://hrdc.mu.ac.in/university.html)                                                                                                                                                    | Number of affiliated colleges                           | University's own figure                                                                                                |
| [University of Mumbai — Wikipedia](https://en.wikipedia.com/wiki/Bombay_University) and [Times Higher Education profile](https://resouces-cms.prd.timeshighereducation.com/world-university-rankings/university-mumbai) | Student enrolment (approximate)                         | The two sources differ, so this is treated as approximate                                                              |
| [Hindustan Times, 23 Sep 2019 (PressReader)](https://www.pressreader.com/india/hindustan-times-lucknow/20190923/282080573554311)                                                                                        | Mumbai district college count (AISHE)                   | Older data                                                                                                             |
| [Lokmat Times on AISHE](https://www.lokmattimes.com/maharashtra/up-has-highest-number-of-colleges-in-country-followed-by-maharashtra-aishe-report/amp)                                                                  | Maharashtra college density                             |                                                                                                                        |
| [Free Press Journal, suburban rail ridership](https://www.freepressjournal.in/mumbai/mumbai-suburban-rail-earns-more-despite-lower-ridership-post-pandemic-travel-shift)                                                | Daily suburban rail ridership, 2025-26                  |                                                                                                                        |
| Website events recorded by the app (`site_events`)                                                                                                                                                                      | Visits, section views and CTA clicks on the public site | Anonymous. Nothing is recorded when the browser sends Do Not Track or Global Privacy Control.                          |

The metrics are kept apart in the app and in this README, and are never mixed:

- **Website visits** come from the site's own counter.
- **Reach, impressions and clicks** are platform-reported.
- **Platform conversions** are platform-reported. The dataset has none, so they show as "not recorded".
- **Unique registrations** and **verified attendees** are festival records.

Platform-reported spend and recorded expenses are also shown separately.

---

## 5. Prioritisation framework

### 5.1 Criteria and weights

Each candidate strategy is scored from 1 to 5 on each criterion. The scores are judgments informed by the baseline data, not measurements.

| Criterion                      | Weight | What 5 means                                      |
| ------------------------------ | -----: | ------------------------------------------------- |
| Attendance impact              |    30% | Adds the most verified attendees                  |
| Cost efficiency                |    20% | Lowest cost per verified attendee in the baseline |
| Evidence                       |    20% | Strong, direct support in the dataset             |
| Feasibility and time to launch |    15% | Can start within two weeks with the current team  |
| Operational risk (5 = lowest)  |    15% | Low safety, cost-overrun and volunteer-load risk  |

### 5.2 Scores

| Strategy                         | Impact | Cost | Evidence | Feasibility | Risk | **Weighted** | Rank |
| -------------------------------- | :----: | :--: | :------: | :---------: | :--: | :----------: | :--: |
| Inter-college competitions       |   5    |  4   |    5     |      4      |  4   |   **4.50**   |  1   |
| Student referral rewards         |   3    |  5   |    5     |      5      |  5   |   **4.40**   |  2   |
| Campus ambassadors               |   4    |  4   |    4     |      3      |  3   |   **3.70**   |  3   |
| Sponsor-funded headline night    |   5    |  2   |    1     |      2      |  1   |   **2.55**   |  4   |
| Reels and creators (capped test) |   2    |  1   |    1     |      5      |  4   |   **2.35**   |  5   |

**Deprioritised:**

- **Standalone influencer deals:** the creator channel had the lowest show-up (50%) and a cost of ₹337 per attendee.
- **App-download giveaways:** these run inside the brand stalls of strategy 4 instead.
- **Guest talks:** these are part of the Literature vertical instead.

### 5.3 Scale / change / stop rules

The same rules are used on the dashboard, by the AI analyst and in the strategy deck. They are defined in code in `src/lib/growth/metrics.ts` (`DECISION_RULES`).

| Verdict                             | Rule                                                                            | Where the threshold comes from                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Too early                           | Less than ₹20,000 recorded spend **and** fewer than 50 attributed registrations | Too little data to judge                                                                          |
| **Scale**                           | Cost per verified attendee ≤ ₹110 **and** show-up ≥ 75%                         | Every baseline channel that met both was in the ₹69–108 range, and all are below the ₹134 average |
| Keep                                | Anything between scale and change                                               |                                                                                                   |
| **Change**                          | Cost per verified attendee > ₹170 **or** show-up < 65%                          | About 1.27× the baseline cost, and clearly below the 73.2% average show-up                        |
| **Stop**                            | Cost per verified attendee > ₹300 **or** show-up < 45%                          | The creator channel level (₹337)                                                                  |
| Before the event (no attendees yet) | Cost per registration: scale ≤ ₹90, change > ₹130, stop > ₹170                  | Strong channels were ₹54–81 per registration, and the weak ones were ₹137–169                     |

Each campaign row on the dashboard also names its **bottleneck**: the funnel stage where it is furthest below the portfolio average.

---

## 6. Setup instructions

### 6.1 Requirements

- **Node.js 20.6 or newer.** This was tested on Node 24, and the `--env-file` flag needs at least 20.6.
- A **Supabase** project. The free plan is enough.
- A **Google AI Studio** API key for Gemini.

### 6.2 Environment variables

Create `.env.local` in the project root. The file is git-ignored, and real values must never be committed or put in this README.

| Variable                        | Where it is used                  | Where to find it                                           |
| ------------------------------- | --------------------------------- | ---------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Browser                           | Supabase → Project Settings → Data API → Project URL       |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser                           | Supabase → API Keys → Publishable key (`sb_publishable_…`) |
| `SUPABASE_URL`                  | Server                            | Same as `VITE_SUPABASE_URL`                                |
| `SUPABASE_PUBLISHABLE_KEY`      | Server                            | Same as `VITE_SUPABASE_PUBLISHABLE_KEY`                    |
| `GEMINI_API_KEY`                | **Server only**                   | Google AI Studio → Get API key                             |
| `SUPABASE_DB_URL`               | Setup script only, never deployed | Supabase → Connect → Session pooler string                 |
| `ADMIN_EMAIL`                   | Setup script only                 | E-mail address of the first admin, in lower case           |

No service-role key is used anywhere in the Growth Command Center.

### 6.3 Database

```sh
npm install
node scripts/apply-growth-sql.mjs            # applies pending migrations once each
node scripts/apply-growth-sql.mjs --status   # shows what is applied, changes nothing
```

The script applies the seven files in `docs/growth-command-center/sql/` in order:

- Each file runs in its own transaction.
- Each applied file is recorded in `growth_schema_migrations`, so a file never runs twice.
- It adds the `ADMIN_EMAIL` invite.
- It prints the expected totals: 3,625 / 2,800 / 2,050 / ₹2,74,000.

In Supabase → Authentication → Sign In / Providers, turn **Confirm email** off. The app sends no e-mails. Access is controlled by the invite list instead.

### 6.4 Run locally

```sh
npm run dev:local     # loads .env.local for both the browser and the server
```

Open the local address Vite prints and add `/growth`. Then choose **"Invited but no account yet? Create one"** and sign up with `ADMIN_EMAIL`.

Other commands:

```sh
npm run lint
npm test
npm run build
```

### 6.5 Deploy to Vercel

1. Import the GitHub repository into Vercel.
2. Add these environment variables:
   - `NITRO_PRESET=vercel`
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `GEMINI_API_KEY`
3. Deploy. Every push to `main` redeploys.

### 6.6 Giving people access

1. The admin opens **Team** and invites an e-mail address with a role.
2. The person opens `/growth` and creates an account with that e-mail address.
3. An address that has not been invited is rejected by the database.

| Role      | Can do                                                                                   |
| --------- | ---------------------------------------------------------------------------------------- |
| viewer    | Read everything                                                                          |
| marketing | Campaigns, results, CSV import, tasks, AI analyst                                        |
| finance   | Budget lines and expenses, tasks, AI analyst                                             |
| admin     | Everything, plus deletes, targets and team management. The last admin cannot be removed. |

---

## 7. How the Growth Command Center works

| Page             | What it does                                                                                                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Dashboard**    | Shows these panels, all for the selected period: KPI cards, the festival funnel next to the campaign funnel, targets versus actuals, the projection, a campaign table with verdicts and bottlenecks, a weekly trend, and budget and task status. |
| **Campaigns**    | Create and edit campaigns (only admins can delete them), and record daily results. Festival totals and campaign-attributed results are separate fields. There is also a **CSV import** with a downloadable template, described below.            |
| **Tasks**        | Tasks with an owner, due date, priority, status and linked campaign.                                                                                                                                                                             |
| **Budget**       | Budget lines and recorded expenses in INR. Platform-reported spend is shown separately and never added to expenses.                                                                                                                              |
| **AI Analyst**   | Answers questions using the live database. See below.                                                                                                                                                                                            |
| **Team** (admin) | Invites, roles and removal of members.                                                                                                                                                                                                           |

**CSV import** checks the file before anything is written:

- required and unknown columns
- valid dates
- non-negative numbers
- known campaign codes
- duplicate rows inside the file
- rows that already exist in the database (same campaign and date)

The import runs as one database transaction, so either the whole file is imported or nothing is.

**AI Growth Analyst** uses Gemini `gemini-3.5-flash` with function calling:

- **It reads real data.** The model calls server-side tools that query Supabase with the signed-in user's permissions (row-level security applies). The tools are `get_overview`, `get_campaign_performance`, `get_trend`, `get_campaigns`, `get_budget` and `get_tasks`.
- **It keeps context.** The last 24 messages are sent with each question, so follow-ups work.
- **It says what is missing.** The system prompt lists the data the database does not hold, such as platform conversions, demographics and real Madhukala history. The analyst must say so instead of guessing.
- **It creates tasks only with confirmation.** `propose_task` only suggests a task. Nothing is written until the user clicks **Create task**.
- **Arithmetic is done in code.** A `calculate` tool uses a safe evaluator, not `eval`.
- **Privacy and security.**
  - The API key exists only on the server.
  - Assignee names and e-mail addresses are never sent to Gemini; a task shows only whether it is assigned.
  - Each answer is logged in `ai_analyses`, together with the data the answer used.
- Every answer has a "Data used" panel showing which tools ran.

**Security summary:**

- Row-level security on every table, with a role model in the database.
- Sign-up is invite-only, enforced by a trigger.
- Anonymous visitors can only call `track_site_event`.
- `/growth` is excluded from search engines by `robots.txt` (`Disallow: /growth`) and a `noindex` meta tag, and it is rendered only in the browser.

---

## 8. Tools used

| Area             | Tool                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------- |
| Framework        | TanStack Start (React 19, Vite), TypeScript in strict mode                                    |
| UI               | Tailwind CSS 4, shadcn/ui (Radix), lucide icons, Recharts                                     |
| Data and auth    | Supabase (Postgres, Auth, row-level security, RPC functions)                                  |
| AI               | Google Gemini API (`gemini-3.5-flash`) with function calling, called from a server function   |
| Hosting          | Vercel (Nitro `vercel` preset)                                                                |
| Validation       | zod (server function input), a custom CSV parser and validator                                |
| Original website | Built with Lovable                                                                            |
| Build assistance | Claude Code (AI coding assistant) for the Growth Command Center code, the SQL and this README |
| Testing          | Vitest, ESLint, `tsc`, and a PGlite (PostgreSQL 16) test run of the migrations with 24 checks |

---

## 9. Known limitations

- **The data is synthetic.** The baseline is CampusFest 2025, not MADHUKALA history, so every target is an assumption until real registrations arrive.
- **Attribution is not proof of impact.** Channel results are recorded attribution. There are no control groups, so the incremental effect of a channel is unknown.
- **The 6,000-bed capacity is unverified.** Stretch targets depend on confirming beds, food and security.
- **Some metrics are missing from the dataset.** It has no platform conversions or platform-reported ad spend, so they show as "not recorded" instead of zero. Website visits start at zero and grow only from real traffic to the deployed site.
- **No multi-year trend exists.** The projection is a straight line from the last 14 days, and it does not model seasonality or a last-week surge.
- **The AI analyst can be wrong.** It is limited to the data the tools return and is told to say when it does not know. Its answers should still be checked against the dashboard. It also depends on the Gemini API quota and availability.
- **The CSV import covers daily campaign metrics only.** Festival totals and expenses are entered in forms.
- **Access is invite-only and no e-mails are sent.** Password reset by e-mail is not set up, so an admin can re-invite someone instead.
- **The Mumbai figures are approximate.** The college and ridership figures come from public sources that differ by year and method, and they are used only to justify the location, not in any calculation.

---

## Original project notes

The festival website was created with [Lovable](https://lovable.dev) (project: https://lovable.dev/projects/ddb55425-fcf2-43bb-b775-15f55462d22c). Changes pushed to `main` sync back to Lovable.
