# ScholarStudy — Personal Study Manager Web App

A complete, zero-dependency personal study companion featuring:

- **Today (`/`)**: Daily motivation quote (AI-powered via Gemini or offline fallback), live persistent Study Timer (Stopwatch, Pomodoro 25m, 45m Focus), Today's Classes with Present / Absent / Cancelled taps + Mark All Present, and Daily Tasks with automatic carry-over.
- **Attendance & Bunk Impact (`/attendance`)**: Live subject attendance percentages, status signals (On target / Close to line / Below target), Safe-to-Bunk counter, "What if I bunk 1, 2, or 3?" simulator, and Recovery Calculator (`smallest N where (attended + N)/(total + N) >= target`).
- **Attendance History (`/attendance/history`)**: Monthly calendar to view and edit past attendance records for any date or month.
- **Subjects & Timetable (`/timetable`)**: AI Timetable Photo Scanner with editable review sheet + manual subject manager & 7-day × 8-period weekly timetable grid.
- **Daily Tasks (`/tasks`)**: Full task list by date, priority/subject tags, filters, and unfinished task carry-over.
- **Monthly Stats (`/stats`)**: Total study hours, best day, daily average, monthly attendance %, interactive bar/line study minutes chart, daily task completion chart, and subject study breakdown.
- **Coding Library (`/coding`)**: Topic libraries (Array, String, Maths, Recursion + custom topics), solved problem log with difficulty/language tags, syntax-highlighted code viewer, VS Code screenshot storage (IndexedDB), numbered/alphabetical sorting, weekly & monthly charts, 16-week streak heatmap, and daily history.

## Running Locally

Double-click `start.bat` or run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\server.ps1 -Port 4173
```

Then open `http://localhost:4173` in your browser.

## Optional Cloud Sync & AI Setup

1. Open **Settings** in the app sidebar to add:
   - **Gemini API Key** for AI-generated daily quotes and AI timetable photo scanning.
   - **Supabase URL & Anon Key** after running `supabase/migrations/001_initial_schema.sql` in your Supabase SQL Editor.
2. Export or import full JSON backups and CSV attendance reports anytime from **Settings**.
