# HostelOS — Project Instructions

## Compulsory after every code change
After **every** code change (feature, bug fix, config or refactor):

1. Update `CHANGELOG.md` in the project root:
   - Add a new entry at the top under `## [Unreleased]` with the date, what changed, which files, and why.
   - Keep the **Current Status** section at the bottom up to date (what works, known issues, checks run).
2. Commit the change and push to `origin main`. The push triggers the GitHub Actions deploy (`.github/workflows/deploy.yml`), which updates the Azure server automatically.
3. After the push, check that the deploy works: wait about 1–2 minutes, then check `http://172.198.141.214/api/health` returns `status: OK` and `db: connected`. If the deploy fails, check the GitHub Actions run or SSH to the server and check `pm2 logs hostel-backend`.
4. Never commit secrets: `.env`, `node_modules/`, `frontend/dist/` and `backend/uploads/` are in `.gitignore`.

Do not skip this, even for small edits. Do not wait to be asked.

## Deployment (Azure VM)
- Live web root: `/var/www/hostelos`
- Backend: `/var/www/hostelos/backend`, entry `server.js`, env file `/var/www/hostelos/backend/.env` (loads by absolute path, not cwd).
- Frontend build: `/var/www/hostelos/frontend/dist` (Nginx serves this folder; `/api` and `/uploads` proxy/serve from Nginx config `/etc/nginx/sites-available/hostel`).
- PM2 process name: `hostel-backend` (cwd `/var/www/hostelos`). Logs: `pm2 logs hostel-backend --lines 50 --nostream`.
- Public URL: `http://172.198.141.214`
- SSH: `ssh -i "C:\Users\SAFEEL\Downloads\hostelos-server_key.pem" azureuser@172.198.141.214`
- GitHub repo: `https://github.com/Charminglance/hostelos` (branch `main`).
- Database: MongoDB Atlas cluster `hostelos-cluster`. Credentials are only in the server `.env` (and Azure secret), never in git.
- Re-seed on server: `cd /var/www/hostelos/backend && npm run seed` (safe; use `npm run seed:reset` only to wipe).
- The old `~/HostelOS` copy was removed; only `/var/www/hostelos` exists on the server.

## Project layout
- `backend/` — Node.js + Express + MongoDB (Mongoose) API. Entry: `server.js`, app: `app.js`, routes in `routes/`, models in `models/`, helpers in `utils/`, auth/profile middleware in `middleware/`.
- `frontend/` — React 18 + Vite + Tailwind. Pages in `src/pages/`, API client in `src/api/index.js`, auth/profile state in `src/context/AuthContext.jsx`.
- `backend/tests/api.test.js` — API tests using `node:test` + `supertest` against a local test DB (`hostel_mgmt_test`).

## Conventions
- Multi-tenant: keep queries scoped by `college_id`; students only see their own records.
- Students must complete 100% of their profile (`utils/profileCompletion.js`, `middleware/profile.js`) before leave, outings, room requests/applications, complaints and feedback.
- `backend/utils/seed.js` is safe by default and keeps existing data. Use `npm run seed:reset` (or `--reset`) only when you want to wipe demo data.
- Backend: `cd backend && npm test` and `npm run dev` (port 5000). Frontend: `cd frontend && npm run build` and `npm run dev` (port 5173).

## Known things
- Production PM2 runs with cwd `/var/www/hostelos`, so `server.js` must load `backend/.env` by absolute path.
- If `frontend/dist` on the server is missing after a failed build, copy a local build: `tar -czf - -C frontend dist | ssh ... "tar -xzf - --strip-components=1 -C /var/www/hostelos/frontend/dist"`.
- Nginx serves `/var/www/hostelos/frontend/dist`; the deploy workflow builds the frontend on the GitHub runner and copies it to the server. Do not run `npm run build` on the 1 GB Azure VM; Vite gets killed for low memory.
- `backend/.env` on the server is untracked; do not delete it during deploys.
- Vite dev proxy forwards `/api` and `/uploads` to port 5000.
