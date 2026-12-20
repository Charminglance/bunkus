# Bunkus

Smart hostel management for colleges and hostels. Bunkus helps staff manage students, rooms, attendance, fees, complaints, visitors, leave, outings, mess, announcements, and reports in one place. Students get a self-service portal for their own profile, room, attendance, fees, and requests.

Live app: [bunkus.app](https://bunkus.app)

## What Bunkus Does

- Manages student records, profiles, documents, and college-wise access.
- Allocates and tracks rooms, beds, hostels, blocks, and floors.
- Records daily attendance and gate QR activity.
- Handles fees, invoices, fines, ledgers, receipts, and payment orders.
- Manages complaints, feedback, leave, outings, room requests, visitors, and announcements.
- Supports mess attendance and monthly bills.
- Gives staff dashboards and reports.
- Supports multiple colleges in one system, with college-level data isolation.
- Uses role-based access for super admin, college admin, warden, guard, mess staff, and students.

## Using the Portals

- Sign-in has a light, single-column layout on phones and a campus illustration on larger screens. The Sign in button is black at every width. Decorative motion respects the device's reduced-motion setting.
- The Notice Board shows each announcement's author, time, and category. Staff can post, pin, and edit notices.
- Wardens can see their assigned college below the Bunkus logo in the navigation menu. On smaller screens, room applications and change requests show the student, request details, status, and review button in stacked rows.
- Students with an incomplete profile can open **Edit profile** from the completion bar. Students can check a submitted room application's status in **My Room** while the warden reviews it.

## Built With

- Frontend: React 18, Vite, Tailwind CSS, React Router, Axios, Recharts.
- Backend: Node.js, Express, MongoDB with Mongoose.
- Auth: JSON Web Tokens.
- File uploads: Multer.
- Payments: Razorpay integration.
- QR codes: qrcode and html5-qrcode.
- Deployment: GitHub Actions, Nginx, PM2, Azure VM.
- Tests: Node test runner with Supertest.

## Project Structure

```text
Repository root/
  backend/        Express API, models, routes, seed scripts, tests
  frontend/       React app built with Vite
  .github/        GitHub Actions deployment workflow
  CHANGELOG.md    Change history and current status
  AGENTS.md       Codex project instructions
  README.md       This file
```

## Roles

- Super admin: manages all colleges and system-wide data.
- College admin: manages one college and its hostels, students, rooms, and fees.
- Warden: handles students, rooms, attendance, leave, outings, and complaints.
- Guard: uses QR scanning and gate activity tools.
- Mess staff: manages mess attendance and monthly bills.
- Student: views and updates their own profile, room, attendance, fees, and requests.

## Getting Started

### Requirements

- Node.js 18 or later
- npm
- MongoDB running locally or a MongoDB connection string
- Git

### 1. Clone the project

```bash
git clone https://github.com/Charminglance/bunkus.git
cd bunkus
```

### 2. Install dependencies

```bash
npm run install:all
```

This installs packages for both the backend and frontend.

### 3. Create the backend environment file

Create `backend/.env` with your own values. Do not commit this file.

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/hostel_mgmt
JWT_SECRET=replace-with-a-strong-secret
FRONTEND_URL=http://localhost:5173

# Optional features
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
```

### 4. Seed demo data

```bash
npm run seed
```

Use this to create demo colleges, hostels, rooms, and users. It is safe by default and keeps existing records. To wipe and rebuild demo data, use:

```bash
npm run seed:reset
```

### 5. Start the backend

```bash
npm run dev:backend
```

The API runs on http://localhost:5000. Health check: http://localhost:5000/api/health.

### 6. Start the frontend

In another terminal:

```bash
npm run dev:frontend
```

The web app runs on http://localhost:5173. Vite forwards `/api` and `/uploads` to the backend.

## Tests

Run backend tests:

```bash
npm test
```

The tests use `hostel_mgmt_test` by default. MongoDB must be running. If you set `MONGO_URI_TEST`, use a disposable database because the suite clears it.

Build the frontend:

```bash
npm run build
```

## Environment Notes

- `backend/.env` is never committed.
- `PORT=0` from the shell is ignored by the backend. It uses port 5000 by default.
- Production loads `backend/.env` by absolute path, so the file must exist at `/var/www/hostelos/backend/.env`.
- Student profile completion is checked before leave, outings, room requests, complaints, and feedback.

## Deployment

GitHub Actions runs the backend API suite against an isolated MongoDB service and builds the frontend for pull requests and pushes to `main`. After both checks pass on `main`, it updates the Azure backend, checks API health, and uploads the verified frontend build.

Live details:

- App: [bunkus.app](https://bunkus.app)
- API health: [bunkus.app/api/health](https://bunkus.app/api/health)
- Production frontend origin: `FRONTEND_URL=https://bunkus.app`
- Server folder: `/var/www/hostelos`
- Backend process: `hostel-backend`
- Nginx serves `frontend/dist`, proxies `/api`, and exposes only complaint photos under `/uploads/complaints/`.

Keep these upload locations in the active Nginx site:

```nginx
location /uploads/complaints/ {
    alias /var/www/hostelos/backend/uploads/complaints/;
}

location /uploads/ {
    return 404;
}
```

Validate and apply changes with `sudo nginx -t && sudo systemctl reload nginx`.

After a push, wait about one to two minutes and check the health endpoint. If the deploy fails, check the GitHub Actions run or server logs with `pm2 logs hostel-backend`.

## Security

- Passwords are hashed with bcrypt.
- API routes use JWT authentication and role checks.
- College data is scoped by `college_id`.
- Students can only access their own records.
- Secrets stay in environment files and are not stored in Git.
- Student documents use an authenticated download endpoint and disable download caching. Complaint photo links are public.

## Contributing

1. Create a feature branch.
2. Make focused changes.
3. Run the backend tests and frontend build.
4. Update `README.md` and `CHANGELOG.md` for every change.
5. Open a pull request against `main`.

## Support

For project instructions, see `AGENTS.md`. For setup and deployment, use the instructions above and consult `CHANGELOG.md` for known issues.
