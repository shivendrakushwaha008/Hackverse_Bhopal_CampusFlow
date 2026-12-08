# CampusFlow — Smart Campus AI Hub

Full-stack campus companion built with React + Vite, Express, SQLite (`node:sqlite`), and `@google/genai`.

## Features
- **Verified Login & Registration Gate** (with 6-digit verification code + 1-Click Demo Student & Demo Admin)
- **Overview Hub** (real-time synced stats & interconnected campus activity feed)
- **1. Campus Pulse** (circular/notice AI decoder & pinned deadlines)
- **2. CivicLens** (issue reporting with photo upload, auto-triage & Admin resolution)
- **3. Lab & Resource Co-Pilot** (equipment matching & lab pass booking)
- **4. Lost & Found Matchmaker** (item reports & automatic similarity matching)
- **5. Smart Attendance** (QR/session code check-in, Present/Absent logging & 75% rule calculator)
- **6. Smart Library** (book search, 14-day borrow/return & reading room seat reservation)
- **7. Canteen & Wallet Accounts** (wallet top-up, food ordering with pickup tokens & ledger)
- **8. Campus Facilities & Shuttle** (live shuttle schedule, hostel, sports, medical & bonafide requests)
- **CampusFlow AI Assistant** (context-aware floating assistant)

## Configuration
Edit `.env` to replace the placeholder `GEMINI_API_KEY` with your real key from Google AI Studio:
```env
GEMINI_API_KEY=your_real_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
PORT=5002
```

## Run
```bash
npm run dev
```
- Frontend: `http://localhost:5174`
- Backend: `http://localhost:5002`

## Deploy (Render / Railway)
1. Push this repository to GitHub (`.gitignore` excludes `.env`, `node_modules`, `client/dist`, and local SQLite files).
2. **Render**: Create a **New Blueprint** (uses `render.yaml` + `Dockerfile`) or **Web Service (Docker)** pointing to your repo.
   - Set `GEMINI_API_KEY` (optional; smart local fallback works automatically if omitted) and `AUTH_SECRET`.
   - For persistent SQLite data across redeploys, mount a disk (e.g., `/data`) and set `CAMPUSFLOW_DB_PATH=/data/campusflow.db`.
3. **Railway**: Create a **New Project → Deploy from GitHub repo** (uses `railway.json` + `Dockerfile`), add a Volume mounted at `/data`, and set `CAMPUSFLOW_DB_PATH=/data/campusflow.db`, `AUTH_SECRET`, and `GEMINI_API_KEY`.
