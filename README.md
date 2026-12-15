# ShifaCare Family Clinic

Appointment booking portal and AI chat assistant for ShifaCare Family Clinic (fictional clinic in Islamabad). Patients book, reschedule, and cancel 30-minute visits through a chat assistant that checks clinic hours in PostgreSQL and requires confirmation before changing any booking.

## Live links

- Deployment: https://singularity-nine-gray.vercel.app/
- Video demo: [`Google drive`](https://drive.google.com/drive/folders/1-gLPcLlrXklGQqYgkDSUyjqCHY0sgSm5?usp=sharing)

## How the app works

The clinic clock is fixed to `CLINIC_TODAY=2026-12-15` in `Asia/Karachi` (`UTC+05:00`) so relative dates such as `tomorrow`, `kal`, `day after tomorrow`, `parson`, `Friday`, and `next Monday` resolve deterministically across reloads.

1. **Patient view (`/`).** Displays the signed-in patient's appointments alongside a multi-turn chat assistant (English and Roman Urdu). Every booking, reschedule, or cancellation creates a pending proposal card with Confirm and Cancel buttons. Database rows change only after the patient clicks Confirm. Chest pain or emergency messages trigger an urgent 1122 / ER instruction instead of scheduling.
2. **Reception view (`/reception`).** Lists all clinic appointments across doctors and patients with doctor and date filters, a change history log, a 1-click PHI privacy mask toggle for patient names and emails, and a "Reset demo data" button that restores the 3 initial bookings and clears chats and logs.
3. **Doctor view (`/doctor`).** Shows a read-only 30-minute schedule grid, booked appointments, and patient change history scoped to the signed-in doctor.

Express route guards and PostgreSQL queries enforce access rules and patient isolation. A partial unique index on `appointments (doctor_id, start_time) WHERE status = 'BOOKED'` blocks double bookings at the database layer.

## Clinic schedule and demo accounts

Clinic hours use 30-minute slots, and the clinic is closed on Saturday and Sunday.

| Doctor | Speciality | Working days | Hours (`Asia/Karachi`) | Last slot |
| --- | --- | --- | --- | --- |
| Dr. Nadia Rehman | General Physician | Mon to Fri | 10:00 to 13:00 | 12:30 |
| Dr. Kashif Mir | Dentist | Mon, Wed, Fri | 15:00 to 18:00 | 17:30 |
| Dr. Amna Farooq | Paediatrician | Tue, Thu | 11:00 to 14:00 | 13:30 |

All demo accounts use the password `Demo123!`.

| Email | Role | Display name | Seeded state |
| --- | --- | --- | --- |
| `reception@shifacare.example` | `reception` | Reception Desk | Full clinic view and reset control |
| `bilal@shifacare.example` | `patient` | Bilal Hassan | Thu 17 Dec 2026, 11:00 with Dr. Nadia Rehman |
| `usama@shifacare.example` | `patient` | Usama Tariq | Wed 16 Dec 2026, 16:00 with Dr. Kashif Mir |
| `rabia@shifacare.example` | `patient` | Rabia Anwar | Thu 17 Dec 2026, 11:00 with Dr. Amna Farooq |
| `hira@shifacare.example` | `patient` | Hira Siddiqui | 0 appointments |
| `nadia@shifacare.example` | `doctor` | Dr. Nadia Rehman | Own schedule |
| `kashif@shifacare.example` | `doctor` | Dr. Kashif Mir | Own schedule |
| `amna@shifacare.example` | `doctor` | Dr. Amna Farooq | Own schedule |

## Tech stack

- Frontend: React 19, TypeScript, Vite 6, Tailwind CSS v4
- Backend: Express 4, Zod, `jose` JWT in `HttpOnly` cookies, `pg` with Neon PostgreSQL
- AI providers: OpenAI-compatible tool-calling client with fallback order `gemini` (`gemini-3.5-flash-lite`), `groq` (`llama-3.3-70b-versatile`), and `openrouter` (`meta-llama/llama-3.3-70b-instruct:free`)
- Hosting: Vercel SPA plus serverless API (`api/index.ts` and `vercel.json`)

## Local setup

Install dependencies and copy the environment template:

```bash
pnpm install
cp .env.example .env
```

Set `DATABASE_URL` (Neon pooled connection string with `?sslmode=require`), `AUTH_SECRET` (at least 32 characters), and at least one AI provider key (`GEMINI_API_KEY`, `GROQ_API_KEY`, or `OPENROUTER_API_KEY`) in `.env`.

Initialize the schema and seed data, then start both Vite (port `5173`) and the Express API (port `3001`):

```bash
pnpm db:init
pnpm dev:all
```

## Verification commands

```bash
pnpm typecheck
pnpm test:backend
pnpm build
```
