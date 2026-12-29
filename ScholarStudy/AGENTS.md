# Study Manager App — Architecture & Agent Notes

## Overview
A personal study companion covering:
- **Today Dashboard (`/`)**: AI daily motivation quote, persistent study stopwatch/Pomodoro, today's scheduled classes, and daily tasks with carry-over.
- **Attendance (`/attendance`)**: Live per-subject percentages, status signals (on target / close to line / below target), safe-to-bunk buffer, "What if I bunk 1/2/3?" simulator, and recovery calculator (`smallest N where (attended + N) / (total + N) >= target`).
- **Attendance History (`/attendance/history`)**: Monthly calendar to view and overwrite attendance records (`subject_id + date + period`) for any past day or month.
- **Subjects & Timetable (`/timetable`)**: Weekly timetable grid (weekdays `0-6`, periods `1-8`), per-subject target %, and **AI Timetable Photo Scan** with an editable review sheet before saving.
- **Tasks (`/tasks`)**: Daily task list with unfinished task carry-over and completion progress bar.
- **Monthly Stats (`/stats`)**: Daily study minutes bar/line chart, daily task completion chart, and monthly KPIs (total hours, best day, daily average, monthly attendance).
- **Coding Library (`/coding`)**: Topic libraries (Array, String, Maths, Recursion, plus user-created topics), problem entries with pasted code, difficulty/language tags, VS Code screenshots, numbered/alphabetical sorting, weekly & monthly charts, streak heatmap, and daily history.
- **Auth (`/auth`)**: Account sign-up/sign-in and instant demo workspace.

## Persistence Approach
1. **Local-First Browser Storage (Zero Setup Required)**:
   - Structured data (`profiles`, `subjects`, `timetable_slots`, `attendance_records`, `tasks`, `study_sessions`, `daily_quotes`, `coding_topics`, `coding_solutions`, `timer_state`) is persisted per-user in `localStorage` under `scholar_study_v1_<userId>`.
   - Large binary assets (VS Code screenshots for `coding_solutions`) are stored in **IndexedDB** (`scholar_study_media`, object store `screenshots`) keyed by `userId/solutionId`, keeping `localStorage` fast and well under quota limits.
2. **Optional Cloud Sync (Supabase)**:
   - See `supabase/migrations/001_initial_schema.sql` for the complete PostgreSQL schema, Row-Level Security policies, grants, and private `coding-screenshots` Storage bucket with owner-folder (`(storage.foldername(name))[1] = auth.uid()::text`) policies.
   - Users can connect their Supabase Project URL & Anon Key in the in-app **Settings** modal (`src/lib/supabase.js`) to sync records and upload screenshots privately via Supabase Auth + PostgREST + Storage.
3. **AI Features (Daily Quote & Timetable Photo Scan)**:
   - Implemented in `src/lib/ai.js`.
   - When a Gemini API key is configured in Settings, calls `generateContent` (`gemini-2.5-flash`) with strict JSON schema output for timetable photo parsing (`{ subjects: [{ name, emoji, slots: [{ weekday, period }] }] }`), clamping weekday `0..6`, period `1..8`, deduping by lowercase subject name, and capping subject count.
   - Daily motivation quotes are cached 1 row per user per date (`daily_quotes`), falling back to a curated offline collection when AI is not configured or unavailable.

## Route Metadata
- `src/lib/router.js` manages client-side navigation (History API on `http://localhost` with hash fallback) and updates `document.title`, `<meta name="description">`, Open Graph (`og:title`, `og:description`), and Twitter (`twitter:title`, `twitter:description`) tags per route.
