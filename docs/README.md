# Days

A habit and routine tracker: build routines from repeating actions or step-by-step sequences, then check them off day by day.

- `frontend/` — React Router app (client-rendered; only the home page is pre-rendered)
- `backend/` — Go API on Supabase Postgres, with Supabase auth

## Run locally

```bash
cp .env.example backend/.env        # fill in the Backend section
cp .env.example frontend/.env       # fill in the Frontend section

cd backend && go run ./cmd/api      # http://localhost:8080
cd frontend && npm install && npm run dev   # http://localhost:5173
```
