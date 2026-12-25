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
- Tracks tagged laundry pickups, actual charges, and worker payouts.
- Gives staff dashboards and reports.
- Supports multiple colleges in one system, with college-level data isolation.
- Uses role-based access for super admin, college admin, warden, guard, mess staff, and students.

## Using the Portals

- Students can sign in with their hostel admission number or saved email address. A real email address is required to complete the student profile. Staff sign in with email.
- Sign-in has a light, single-column layout on phones and a campus illustration on larger screens. The Sign in button is black at every width. Decorative motion respects the device's reduced-motion setting.
- The Notice Board shows each announcement's author, time, and category. Staff can post, pin, and edit notices.
- Wardens can see their assigned college below the Bunkus logo in the navigation menu. On smaller screens, room applications and change requests show the student, request details, status, and review button in stacked rows.
- Students with an incomplete profile can open **Edit profile** from the completion bar. Students can check a submitted room application's status in **My Room** while the warden reviews it. Only one active room application (`pending`, `approved`, or `waitlisted`) is allowed per student per college; before syncing the unique index on an existing database, inspect and close any older duplicates.
- Students can scan meal QR codes from **Mess Menu → Scan meal QR** (opens the QR scanner in meal mode) in addition to gate attendance scanning.
- Creating a `staff` user in **Colleges** also creates their `StaffProfile` directory entry (with optional designation, department, location, and location type) so they appear in the Outings staff directory. Laundry worker hostel assignments remain separate under **Laundry → Assign workers**.
- Unpaid monthly bills without laundry keep their linked invoice in sync on regeneration; bills with laundry, started Razorpay orders, or recorded payments stay locked. Manual settlement from **Monthly Bill** records a transaction and both views read the same invoice settlement status.
- Shared modals use native accessible dialog semantics (`Escape` to close, focus containment, and focus restoration). Super-admin college switching remounts the active page to clear stale state and refetch under the selected college.
- Reports apply the selected date range consistently across attendance, leave, and fee sections, handle each card's failures independently, and route file exports through the authenticated, college-scoped API client.
- The student dashboard uses a single divider above the student's details and links to **Profile** beside them. Controls, inputs, cards, and modals use a consistent rounded scale (`8px` / `12px` / `16px`), primary actions use high-contrast fills in both light and dark modes, secondary actions use neutral outlines across the app (including Laundry), and avatars/alerts use calm flat surfaces.
- Feedback and room requests use shorter controls on narrow screens. Form outlines, scanner controls, and secondary text in Students, Profile, Outings, and Reports use higher-contrast colors.

### Install Bunkus

Open your college's portal over HTTPS. In Chrome or Edge, look for **Install Bunkus** below the sign-in form or in the account menu. You can also install from the browser menu. On iPhone or iPad, open the portal in Safari and choose **Share → Add to Home Screen**.

Each installation opens the portal where it was installed. If you open it offline after a connected visit, it shows a retry screen. Sign-in, records and submissions need an internet connection. The service worker does not cache authenticated pages, API responses or uploads.

Bunkus follows the device's light or dark appearance automatically in both the installed app and the browser, including on the offline retry screen.

To test installation locally, run `npm run build` followed by `npm run preview` from `frontend`. The service worker is enabled in the compiled build.

### Laundry

1. Wardens or college admins go to **Laundry → Assign workers** and assign each worker's existing Staff account to a pickup hostel.
2. Students label their bucket, leave it outside their assigned room, and request a pickup under **Laundry** (with an optional maximum charge cap that workers cannot exceed). They can cancel until a worker confirms pickup.
3. Workers check the room, student, and bucket tag, then confirm pickup. After returning the bucket they enter the actual charge and can add a note.
4. Students have 24 hours after the return to report an issue from their laundry history. Wardens resolve issues before the charge or payout can proceed.
5. Eligible charges appear once on the next newly generated monthly hostel bill, including when the bill for the return month has already been issued. Students can see which bill includes each charge in their laundry history.
6. Under **Laundry → Payouts**, wardens can filter and export per-worker totals by return month. They pay workers separately and then record the payment reference in Bunkus.

## College portals

Bunkus uses one application and database, with college records scoped by `college_id`. Each college has its own sign-in address and name. Super admins use [bunkus.app](https://bunkus.app) for platform administration.

From **Colleges → Add College**, choose a short subdomain such as `mes`. Saving creates the college and its initial administrator. The college detail page links to `https://mes.bunkus.app/login`. Subdomains are unique and use letters, numbers, and internal hyphens. Changing the subdomain changes the sign-in link. Deactivating a college makes its portal unavailable and blocks the linked accounts.

College accounts with a configured subdomain use their own portal for sign-in and authenticated requests. The main domain and its `www` address block those college sessions. Super admins continue to use the main site for platform administration.

### Import a private MES roster

From the `backend` directory, run `node utils/importRoster.js <roster.json> <college-subdomain> "<hostel name>"` for a read-only preview. The JSON array uses `name` and `admission_number`. Use only rows with known admission numbers. The importer adds `MESCEKT` to numeric-only entries and preserves printed prefixes. It keeps matched accounts, passwords, genuine email addresses, and room allocations.

After verifying the target database and deploying admission-number sign-in to that environment, append `--apply <private-credentials.json>` to import. The file must be outside the repository. Give each student their own temporary password through an approved private channel. The import requires MongoDB 5.0 or later when replacing the old email index.

### Local checks

Set `BUNKUS_BASE_DOMAIN=localhost` in `backend/.env` and restart the API. Open `http://localhost:5173` for the main sign-in and `http://mes.localhost:5173/login` after creating a local college with the `mes` subdomain. Use a separate local database for test colleges. Vite preserves the browser host on API requests.

### Production portal and certificate renewal

The [MES College of Engineering portal](https://mes.bunkus.app/login) uses Bunkus's wildcard DNS and the `bunkus-college-portals` certificate. The apex and `www` use their existing certificate. The wildcard certificate currently expires on **March 20, 2027**. It was issued with manual DNS validation, so it needs manual renewal until a DNS renewal integration is configured.

To renew the wildcard on Azure, run:

```bash
sudo certbot certonly --manual --preferred-challenges dns --cert-name bunkus-college-portals -d '*.bunkus.app'
```

Publish the requested TXT record at `_acme-challenge.bunkus.app` in Name.com and confirm it resolves before continuing in Certbot. After issuance, run `sudo nginx -t && sudo systemctl reload nginx` and verify the MES sign-in over HTTPS. Remove the TXT record for the completed challenge.

### Recreate subdomain hosting

1. At the authoritative DNS provider, add a wildcard `*` record that points at the same public ingress as `bunkus.app`. Keep the existing apex and any explicit DNS records. This single wildcard is what makes new college URLs work without a separate DNS operation for each college.
2. Configure HTTPS for `bunkus.app` and `*.bunkus.app`. For a Let's Encrypt wildcard certificate, use DNS-01 and configure renewal. Keep DNS credentials in the renewal environment.
3. Add `*.bunkus.app` to the Bunkus Nginx HTTPS site's hostnames and serve the same frontend. In its existing API proxy location, forward the requested hostname with `proxy_set_header Host $host;`. Keep the backend port private and reject unrelated hostnames at the edge. Set `BUNKUS_BASE_DOMAIN=bunkus.app` and preserve the HTTPS main-site origin in `FRONTEND_URL`.
4. Validate Nginx, then test the apex, a configured college, an unused subdomain, and sign-in for accounts from two different colleges before sharing links. Verify the wildcard certificate renews successfully. Use explicit DNS records and a certificate covering each hostname if you choose to provision a smaller set of college URLs manually.

References: [Name.com DNS record types](https://iframe.name.com/support/articles/205516858-understanding-dns-record-types), [Let's Encrypt DNS-01](https://letsencrypt.org/docs/challenge-types/), and [Nginx proxy headers](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header).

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

# Required in production for encrypting per-college Razorpay secrets
ENCRYPTION_KEY=replace-with-a-strong-random-secret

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
- Each college connects its own Razorpay account under **Colleges → Settings → Razorpay Online Payments**. Key and webhook secrets are encrypted at rest with AES-256-GCM (`ENCRYPTION_KEY`), never returned by the API, and paired with a raw-body HMAC-verified webhook (`/api/fees/webhooks/razorpay/:collegeId`) handling `payment.captured` and `order.paid` idempotently.
- Bulk student imports whitelist allowed profile fields, assign random temporary passwords returned once in the admin response, mark accounts with `must_change_password`, and encode the student record ID in generated QR codes. Wardens and admins can also generate a one-time temporary password from **Student Detail → Reset Password**, which revokes existing sessions immediately and prompts the student to change it after signing in. Hostel admission numbers are normalized and checked for college-wide uniqueness.
- Notification emails escape user-supplied HTML, link directly to the college's portal subdomain when available, and log SMTP failures instead of ignoring them silently.
- Monthly bill receipt redirects enforce college scope and student ownership before looking up or redirecting to an invoice.
- Production CORS requires `FRONTEND_URL` and disables cross-origin credentialed requests if unset.

## Contributing

1. Create a feature branch.
2. Make focused changes.
3. Run the backend tests and frontend build.
4. Update `README.md` and `CHANGELOG.md` for every change.
5. Open a pull request against `main`.

## Support

For project instructions, see `AGENTS.md`. For setup and deployment, use the instructions above and consult `CHANGELOG.md` for known issues.
