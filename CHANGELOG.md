# Bunkus — Changelog & Status

> This file is updated after every change. See `AGENTS.md` for repository instructions.

## [Unreleased]

- Track 2 (Per-college Razorpay & Webhook):
  - Added AES-256-GCM encryption helper (`backend/utils/cryptoBox.js`, requires `ENCRYPTION_KEY` in production) and `payments` fields on `College` with `select: false` on encrypted secrets.
  - Added `GET/PUT /api/colleges/:id/payments` (college-admin / super-admin scoped, write-only secrets, Key ID validation, copyable webhook URL) and a **Razorpay Online Payments** settings card in `Colleges.jsx`.
  - Switched `POST /api/fees/invoices/:id/create-order` and `verify-payment` to use each college's own Razorpay credentials (no silent placeholder fallback).
  - Added raw-body HMAC-SHA256 verified webhook `POST /api/fees/webhooks/razorpay/:collegeId` (`payment.captured` & `order.paid`), updating `Transaction`, `Invoice`, and linked `MonthlyBill.paid` idempotently.
  - Added 2 Track 2 tests in `backend/tests/api.test.js` (40/40 pass; frontend build passes).

- Track 1 (Auth & Notifications hardening):
  - Added manual admin password reset (`POST /api/students/:id/reset-password`) and **Reset Password** button on `StudentDetail.jsx` with a confirmation dialog and one-time copyable temporary password modal (revokes existing sessions via `session_version += 1`).
  - Added `must_change_password` on `User` (set for bulk imports, auto-generated student registrations, and admin resets; cleared on password change), returned on login/me, with a top banner and Profile highlight prompting users to update temporary passwords.
  - Hardened `backend/utils/notify.js`: escaped HTML entities in email titles/bodies, resolved college subdomain links via `resolvePortalOrigin`, logged email failures instead of swallowing them silently, and refreshed email markup to match Bunkus branding (`Inter`, `#192545`, `#151515`).
  - Added 2 focused tests in `backend/tests/api.test.js` covering HTML escaping/subdomain links and admin reset + `must_change_password` flow.

- Applied approved visual consistency updates (D01, D02, D04, D05, D09):
  - Unified border radius scale across controls (`8px`), cards (`12px`), and dialogs (`16px`).
  - Fixed toast typography (`Outfit` → `Inter`).
  - Replaced gradient avatars, the Room Requests gradient button, and the AI Flags pastel gradient banner with calm flat surfaces and `.btn-primary`.
  - Replaced literal `←`/`→` glyphs with `lucide-react` icons / plain text, switched gate log and leave timestamps to `tabular-nums`, and converted Monthly Bill `PAID`/`UNPAID` badges to sentence case.
  - Standardized neutral `.btn-secondary` outlines globally (removing Laundry's override) and gave dark-mode primary buttons (including Sign-In) high-contrast `#eef3fb` fill with `#0d1421` text.

- Security hardening from the second audit (S01–S04, S06, S07):
  - `POST /api/students` and `POST /api/students/bulk-import`: switched bulk import to `upload.spreadsheet` (in-memory `.xls`/`.xlsx` parsing — previously rejected `.xlsx` with 500), whitelisted allowed profile fields, replaced predictable `reg_no` default passwords with random temporary passwords (`credentials` returned once on bulk import), rolled back `User` on failed `Student.create`, and encoded `student._id` instead of `user._id` in generated QR codes.
  - `GET /api/receipts/bill-receipt/:billId`: enforced `college_id` scope and student ownership before redirecting to the invoice receipt.
  - Student sub-resource routes (`parents`, `medical`, `disciplinary`, `emergency-contacts`): whitelisted allowed fields instead of spreading `req.body`.
  - Normalized and validated `hostel_admission_no` (`/^[a-z0-9-]{2,32}$/i`, unique per college) on student create, update, and bulk import.
  - Moved `module.exports = router;` to the bottom of `backend/routes/students.js` and `backend/routes/outings.js`, and disabled wildcard credentialed CORS when `FRONTEND_URL` is unset in production.
  - Added 3 focused security regression tests in `backend/tests/api.test.js`.

- Resolved the full application audit findings (B01–B18):
  - Billing & finance: synced regenerated unpaid monthly bills with their linked invoices, locked paid/in-progress/laundry bills, serialized payment order/verify/manual writes, synced `MonthlyBill.paid` when settling linked invoices via `/api/fees`, recorded transactions on manual bill settlement, displayed invoice total on receipts, and read shared invoice status across Monthly Bill and Fees.
  - Room allocation & applications: centralized moves/releases with occupancy checks and serialized writes, added a duplicate-application UI/route guard and DB partial unique index for active `RoomApplication` records (`college_id`, `student_id`).
  - Leave & dining: reconciled early leave returns for auto-generated future attendance and meal opt-outs while preserving manual marks and overlapping leaves, fixed date loops in `leave.js` and `attendance.js` exports to use UTC so IST/non-UTC servers do not shift dates, and connected student meal QR scanning from Mess Menu (`?mode=meal`).
  - Laundry: added optional student `max_charge_paise` cap validated and enforced on pickup return.
  - Staff & portals: created `StaffProfile` directory records when adding `staff` users via Colleges, fetched the Outings staff list only when students open the request form, remounted active pages on super-admin college switch, and consolidated shared route-role metadata in `frontend/src/constants/navigation.js`.
  - Reports, exports, accessibility & reliability: aligned report date-range filtering (including zero-capacity guard), isolated dashboard/report widget failures, routed exports through the college-scoped Axios client with response validation, converted shared `Modal` to native `<dialog>`, wired `FormField` for `Select` and Monthly Bill report filters, added loading/error/double-tap guards on AI Flags, Monthly Bill, and Fines actions, and removed 3 unused bindings (`pct`, `MONTH_NAMES`, `User`).
  - Added 7 focused backend regression tests in `backend/tests/api.test.js` (33/33 pass; frontend build passes).

- Simplified the sign-in page's install action to a compact text button.

- Follow the device's light or dark appearance in the installed app, browser, and offline screen.

- Made Bunkus installable per college portal with branded app icons, an install action on supported browsers, and a lightweight offline retry page.

- Improved contrast and narrow-screen controls, simplified student dashboard shortcuts and table headings, and replaced Feedback's character stars with labeled icon buttons.

- Simplified the student dashboard profile link with a single divider above the details, replaced blue-filled buttons with near-black controls, and gave Laundry neutral secondary buttons.

- Required college accounts with a configured subdomain to use their own portal instead of the main or www domain.

- Added student sign-in by hostel admission number, real email entry in profile completion, and a private MES roster importer that preserves existing accounts.

- Added room-side laundry pickups, worker hostel assignments and actual charges, student issue review, monthly bill line items, and exportable worker payout records.

- Changed the MES College of Engineering sign-in address to `mes.bunkus.app`.

- Enabled production college subdomains with wildcard DNS and HTTPS. Verified the existing MES portal at `mesce.bunkus.app` and documented wildcard certificate renewal.

- Added college subdomain provisioning and branded sign-in, with college membership checked at login and on protected requests. Documented the wildcard DNS and HTTPS setup and tightened college scoping in residence, student, attendance, and billing workflows.

- Made the desktop Sign in button black to match mobile.

- Pointed the README's live app and health links to `https://bunkus.app` and documented the production frontend origin.

- Documented the updated portal workflows in the README and made README updates part of every project change.

- Simplified the student profile completion bar with a segmented progress meter and removed the animated underline. The sign-in password field preserves typed capitalization when revealed.

- Restyled the Notice Board as an author-led feed, showed the assigned college name after sign-in, and kept room requests and review actions visible without sideways scrolling on narrow screens.

- Added the official Magic UI particles behind the compact desktop sign-in, count-up metrics on the dashboards, and a short room confirmation effect. The upstream components are from commit `53fb253`.
- Kept the simple light mobile sign-in layout and added black particles and a black Sign in button.
- Renamed the GitHub repository to `Charminglance/bunkus` and updated the clone instructions.
- Renamed the product to Bunkus across the app, browser assets, receipts, payment checkout, notification emails, and project documentation.
- Extended the dimensional treatment across the portal with workspace-specific artwork, a new navigation rail, and refreshed tables, dialogs, notifications, and QR scanning surfaces.
- Give the student dashboard a dimensional residence scene, raised shortcuts, and a clearer My Room card. The entrance settles quickly and respects reduced motion.
- Removed the Claude Code instructions and pointed the repository documentation to `AGENTS.md`.
- Removed the playback button from the redesigned sign-in scene. The campus still loops and respects reduced motion.
- Redesigned sign-in with an inset form, a layered campus stage and room and leave previews. Added a related depth detail to the residence dashboard and kept a static reduced-motion layout.
- Make the room assignment action visible in request reviews and explain when rooms are unavailable.
- Keep the sign-in campus looping without a pause button. Use a cool animated gradient and soft dot texture behind the form on desktop and mobile. Reduced-motion settings keep both scenes still.
- Show the latest saved room application status in My Room. Students can apply again after a rejection.
- Fixed room application submission to use the signed-in student's profile and handle missing or out-of-college student records without crashing.

### Workspaces and daily operations

- Rebuilt the dashboard around room availability, attendance, outstanding work and recent activity. Grouped navigation and gave the main workspaces their own accents, headers and controls.
- Updated rooms, notices, attendance, leave, finance and complaints with clearer task-specific layouts and filters. Connected form labels to native inputs and added compact table loading and empty states.
- Kept the illustrated sign-in scene as a short arrival sequence with reduced-motion support. Removed the playback button.

### Sign-in illustration and dashboard header

- Added an illustrated campus to sign-in with a walking student, drifting clouds and glowing windows. The scene can be paused and follows the device's reduced-motion preference.
- Replaced the dark dashboard banner with a light header and corrected first-name greetings for accounts with titles.

### Dashboard and navigation design

- Carried the sign-in palette into a compact dashboard header and introduced warmer app surfaces, clearer navigation, keyboard-friendly shortcuts, and reduced-motion styles.
- Moved dashboard charts into a separate bundle so student dashboards do not load chart code. Dashboard fee and leave totals now use the full responses.

### Student profile requirement

- Blocked requests and feedback bring students to the profile progress banner, which explains the 100% requirement and links to their profile.

### Website copy

- Simplified labels, instructions, notifications and receipts. Removed decorative emojis and replaced em dashes with plain language or clearer missing-value labels.

### HostelOS brand, document privacy and deployment checks

- Added a navy and teal theme and a HostelOS mark for sign-in, navigation, and the browser tab. Removed demo credential controls from the sign-in page.
- Closed the document access gap for unassigned staff, moved staff upload authorization ahead of file writes, and replaced document links with authenticated download buttons.
- Added complaint details and optional public photos. Restricted the public upload path in Azure Nginx to complaint photos.
- Restored monthly billing workbook uploads and added backend API tests to the Azure deployment workflow.
- Password changes revoke existing sessions for the affected account.

### 2026-12-18 — README update

- Replaced the short README with a complete project guide. It now covers the app purpose, features, roles, tech stack, folder layout, setup, environment variables, tests, deployment, security, and contribution steps.
- No application code changed.

### 2026-12-18 — Super admin college selector

- Added a college selector in the top bar for super admin. It has an "All Colleges" option and a list of all colleges. The chosen college is saved in `localStorage` under `superAdminCollegeId` and is cleared on logout or when a non-super-admin logs in.
- `frontend/src/context/AuthContext.jsx`: exposes `selectedCollegeId` and `chooseCollege`.
- `frontend/src/api/index.js`: the request interceptor adds `college_id` as a query param to every API call when a college is chosen. `hostelAPI.list`, `hostelAPI.getRoomTypes` and `feesAPI.ledgers` now accept params.
- `backend/middleware/auth.js`: `tenantGuard` sets `req.college_id` from the chosen `college_id` in query or body for super admin. With no choice, super admin still sees all data.
- `frontend/src/components/common/Layout.jsx`: top-bar selector for super admin only; loads colleges with `collegeAPI.list()`.
- `frontend/src/pages/Students.jsx`: list, hostels, export, add-student college prefill and bulk import scope to the chosen college.
- `frontend/src/pages/Fees.jsx`: invoices, fines, ledgers, summary, students, hostels, bulk invoice and export scope to the chosen college.
- `frontend/src/pages/Rooms.jsx`: rooms, hostels and room types scope to the chosen college.
- `frontend/src/pages/Announcements.jsx`: list scopes to the chosen college.
- Backend tests 14/14 pass; frontend build passes. UI not viewed in a browser.

### 2026-12-18 — Standard dropdowns for free-text fields

- Added shared option lists in `frontend/src/constants/options.js`: `BLOOD_GROUPS`, `COURSES`, `DEPARTMENTS`, `STATES`, `PARENT_RELATIONS`, `EMERGENCY_RELATIONS`, `VISITOR_RELATIONS`, `DISCIPLINARY_ACTIONS`.
- `Profile.jsx`: Course, Department, State and Emergency Contact Relation now use dropdowns.
- `Students.jsx`: Course, Department and State now use dropdowns. Year keeps the shared list and keeps saved values.
- `StudentDetail.jsx`: Edit Profile Course, Department and State now use dropdowns. Add Emergency Contact Relation and Disciplinary Action Taken now use dropdowns. Blood Group uses the shared list.
- `Visitors.jsx`: Relation now uses a dropdown.
- All new dropdowns use `withCurrent`, so old saved values stay selectable. Free-text fields such as City, Address, Purpose, Destination and Remarks stay free text.
- Backend tests 14/14 pass; frontend build passes.

### 2026-12-18 — Remove old server copy

- Removed the old `/home/azureuser/HostelOS` copy on the Azure server (287 MB). Only `/var/www/hostelos` remains. Nginx and PM2 already used only `/var/www/hostelos`.
- `CLAUDE.md`: removed the note about the old `~/HostelOS` copy.
- Confirmed the GitHub Actions deploy still works after the removal (push to `main`, frontend copied, backend pulled and PM2 restarted).

### 2026-12-18 — Student detail access fix and import button roles

- `backend/routes/students.js`: `GET /api/students/:id` loaded `college_id` as a populated object, so the college check always failed for warden and college admin (403 "Not authorized to view this student"). The check now uses `college_id._id`. This unblocked the student detail page, including the Documents links and the QR Code tab.
- `frontend/src/pages/Students.jsx`: warden saw Template and Bulk Import buttons that the backend only allows for `super_admin` and `college_admin` (403). These buttons now show only for those two roles.
- Local check on 2026-12-18: started backend and frontend, opened main pages as student, warden and super admin. Verified exports, document links, QR tabs, room create and leave pass. Backend tests 14/14 pass; frontend build passes.

### 2026-12-17 — Role guards and student access fixes

- Split Leave and Outings into staff and student routes. Staff use `/leave` and `/outings`; students use `/my-leave` and `/my-outings`. A student who opens `/leave` or `/outings` is sent to their own page. Staff who open the student pages are blocked.
- Added role guards to every route in `App.jsx` that was missing one: Attendance, Mess, Fees, Complaints, Feedback, Leave, Outings. Each guard uses the same roles as the sidebar menu.
- Updated the sidebar and student dashboard links to use `/my-leave` and `/my-outings` for students.
- Backend: `/api/dashboard` is now staff-only. Students cannot read other students' room occupants, room beds, room availability summary, fee ledgers, mess attendance stats, or another student's QR code. Students cannot create a payment order for another student's invoice.
- Added backend tests for staff-only API blocking, hidden room occupants, own-only QR, and invoice ownership.

### 2026-12-17 — Standard year dropdowns

- Added `frontend/src/constants/options.js` with shared lists: `ACADEMIC_YEARS` (current year ± range, e.g. `2025-26`), `CURRENT_ACADEMIC_YEAR`, `STUDY_YEARS` (1st–5th Year), `CALENDAR_YEARS` and a helper that keeps old saved values selectable.
- `RoomApply.jsx` and `StudentDetail.jsx`: Academic Year is now a dropdown (defaults to the current academic year) instead of free text.
- `Profile.jsx` and `StudentDetail.jsx` edit form: student Year is now a dropdown instead of free text.
- `Attendance.jsx` (My Attendance), `Feedback.jsx` (submit and view) and `MonthlyBill.jsx` (generate, upload, report): year is now a dropdown instead of a number input with up/down arrows.

### 2026-12-17 — Frontend build on GitHub runner

- The 1 GB Azure VM killed the Vite build (out of memory). `deploy.yml` now builds the frontend on the GitHub runner and copies `frontend/dist` to `/var/www/hostelos/frontend/dist` with `appleboy/scp-action`. The server step only pulls, installs backend packages and restarts `hostel-backend`.
- Fixed a comment syntax error in `backend/server.js` that crashed the backend.

### 2026-12-17 — Deployment fixes and automatic git/deploy rule

- `backend/server.js`: load `backend/.env` by absolute path (`__dirname`). PM2 runs with cwd `/var/www/hostelos`, so dotenv could not find `backend/.env` and production crashed with `MONGO_URI` undefined.
- `.github/workflows/deploy.yml`: deploy now targets the live folder `/var/www/hostelos` (was `~/HostelOS`/`~/hostelos`) and restarts PM2 process `hostel-backend` (was `server`).
- `.gitignore`: added. Stopped tracking `node_modules/`, `frontend/dist/`, `backend/.env` and uploads. `backend/.env` stays on the server only.
- `CLAUDE.md`: added deployment details and the rule to update `CHANGELOG.md`, commit, push and verify the deploy after every change.


### 2026-12-17 — Full app audit fixes

**Broken features fixed**
- `backend/routes/students.js`: `GET /api/students/export` and `/api/students/import-template` were defined after `GET /:id`, so Express matched them as a student id and returned 500. Moved both above `/:id`. Student Export and Import Template now work.
- `backend/routes/students.js`: `hostel_admission_no` was accepted by the Add Student form but not saved. It is now saved. Also `GET /:id` now populates `college_id`, so the student detail page shows the college name. Emergency contact delete now checks the student id.
- `backend/models/Attendance.js`: `LeaveRequest` was missing `departed` in the status list and missing `leave_pass_qr`, `leave_pass_token`, `late_by_minutes`, `actual_out_time` fields. Mongoose dropped them, so the leave QR pass never appeared and "Depart" failed. Added all fields.
- `backend/routes/reports.js`: complaint report now groups by category (was grouped by category+status, which made the chart labels show `[object Object]`) and returns `avgResolutionHours` and `urgent` counts.
- `backend/routes/rooms.js`: creating a room as super_admin failed without `college_id`; it now takes `college_id` from the hostel. `floor_no` now comes from the selected floor. `Rooms.jsx` also sets `floor_no` on floor select.
- `frontend/src/pages/Profile.jsx`, `StudentDetail.jsx`: document links now use normal slashes (Windows paths) and `frontend/vite.config.js` proxies `/uploads` to the backend, so uploaded documents open.

**Role and access mismatches fixed**
- QR Scanner: `mess_admin` saw the "Display Gate QR" tab but the backend rejects that role (403). Removed `mess_admin` from the QR scanner nav, route and tab.
- Announcements: `mess_admin` saw edit/delete buttons that returned 403. Backend now allows `mess_admin` to edit/delete.
- Fees: warden saw "Bulk Generate" and "Ledgers" buttons that returned 403. These are now shown only to `college_admin` and `super_admin`.
- Complaints: staff can now see the Update button (backend already allowed it); `mess_admin` now loads complaint stats.
- Campuses: super_admin now gets only the selected college's campuses.
- Nav: added Leave to the security guard menu (they can verify passes and mark depart/return).
- Students: super_admin now gets a college selector for Add Student and Bulk Import (creating without a college failed).
- Colleges: initial admin name/email/password are now required on Add College (creating the admin failed when blank).

**Missing connections fixed**
- Outings: students now get the "Notify Staff at Destination" list (backend allows students to read staff names only).
- Staff Portal: history now also shows returned outings; backend includes `returned` status for staff.
- Mess Admin: QR countdown timer is cleared when the page closes.

### 2026-12-17 — Room change button and QR scanner camera

- Bug: student Dashboard "Request Change" went to `/room-requests`, which is a staff-only route. The guard sent the student back to `/dashboard`, so the screen just blinked with no message.
- `frontend/src/pages/Dashboard.jsx`: "Request Change" now opens `/rooms/change`.
- `frontend/src/pages/RoomApply.jsx`: `/rooms/change` is now a real room change form. It shows the current room, asks for a change reason, shows the profile warning when the profile is incomplete, and calls `POST /api/room-requests/change-request`. Preferred hostel/room stay optional.
- Bug: the student QR scanner kept the camera and flash on after switching tabs, and there was no stop button.
- `frontend/src/pages/QRScanner.jsx`: the scanner now stops and clears the camera when the view unmounts (tab switch or route change), and after a scan. Added a "Close Scanner" button while the camera is open.

### 2026-12-17 — Room request notification links

- Bug: room request notifications opened the 404 page. Warden notifications linked to `/rooms/applications` and `/rooms/change-requests`, but the app route is `/room-requests`.
- `backend/routes/room-requests.js`: warden application notification links to `/room-requests`; warden change notification links to `/room-requests?tab=changes`; student room-change result links to `/dashboard` (students cannot open `/rooms`).
- `frontend/src/pages/RoomRequests.jsx`: reads `?tab=changes` so the change-request notification opens the correct tab.
- `frontend/src/App.jsx`: added redirects from `/rooms/applications` and `/rooms/change-requests` so old notifications already in the database now open the right page.

### 2026-12-17 — Room request eye button, room occupants, profile completion, brainstorm items 1–8

**Requested fixes**
- `backend/utils/seed.js`: fixed the `Hostel.create` call so `warden_id` and `total_capacity` are set (comment no longer swallows them).
- `frontend/src/pages/RoomRequests.jsx`: the eye (review) button now opens the review modal. The modal was passed `isOpen`, but `Modal` checks `open`. Also fixed bed dropdown to use `bed_label`, reset inputs per request, show status for non-pending requests, and made the "Vacate / Remove Allocation" button reachable for allocated applications.
- `frontend/src/pages/Rooms.jsx`: clicking a room opens a detail modal. Each card shows occupant names (first two) and the modal lists all occupants with reg no, bed, department and year, plus a **Details** button to open the student record. Selected room is highlighted.
- `backend/routes/rooms.js`: `GET /api/rooms` and `GET /api/rooms/:id` now include an `occupants` array (student `_id`, reg no, name, email, phone, course, department, year, bed label). Single room also enforces college scope.
- Student profile completion:
  - `backend/utils/profileCompletion.js` — computes % from 14 items (name, phone, course, department, year, blood group, DOB, address, city, state, pincode, parent/guardian, emergency contact, ID document).
  - `backend/middleware/profile.js` — `requireCompleteProfile` blocks students below 100% with `403` `PROFILE_INCOMPLETE`.
  - `backend/routes/students.js` — new self-service routes: `GET/PUT /me/profile`, `POST /me/parents`, `POST /me/emergency-contacts`, `POST /me/documents`. Profile completion is returned.
  - Blocked actions (server side): leave apply, outing request, room change request, room application, complaint create, feedback submit.
  - `frontend/src/context/AuthContext.jsx` — loads student profile and exposes `profileCompletion`, `studentProfile`, `refreshStudentProfile`.
  - `frontend/src/components/common/Layout.jsx` — top progress bar for students below 100% with a "Complete now" link.
  - `frontend/src/components/common/ProfileGate.jsx` — inline warning notice; used in `RoomApply.jsx`, `Leave.jsx`, `Outings.jsx`, `Complaints.jsx`, `Feedback.jsx` (submit buttons disabled while incomplete).
  - `frontend/src/pages/Profile.jsx` — students get completion card, editable academic/personal form, parent form, emergency contact form and ID document upload.

**Brainstorm follow-ups 1–8**
1. Access control: students only get their own record from `GET /api/students`; `GET /api/students/:id` blocks other students and other colleges; `PUT /api/students/:id` whitelists fields and updates user phone; document upload restricted to staff or owner; `GET /api/attendance/daily` and `/summary/:studentId` restrict students to self; `/api/receipts` restricts students to their own invoice and staff to their college; complaints update scoped to college, rating restricted to the complaint owner; leave/outing/room-request review actions scoped to college.
2. Fixed room allocation path: `backend/utils/aiRoomAllocation.js` now imports `RoomApplication` from `models/NewModels` (was `NewFeatures`), uses valid room status `available`, and `StudentMedical` now has `mobility_issue` and `has_disability`.
3. Automated API tests: `backend/tests/api.test.js` (10 tests) using `node:test` + `supertest`; `npm test` in `backend/`. Added `supertest` dev dependency.
4. Data bugs: `Complaint` schema now has `ai_tags` and `ai_note` (AI notes were being dropped). Seed passwords can be overridden with env vars (`SEED_PASSWORD`, `SEED_STUDENT_PASSWORD`, `SEED_STAFF_PASSWORD`, `SEED_MESS_PASSWORD`, `SEED_GUARD_PASSWORD`).
5. Config hardening: `backend/server.js` clears empty/`0` `PORT` from the host shell before dotenv, falls back to port 5000 with a warning, checks `MONGO_URI` and `JWT_SECRET` at startup and warns on placeholder secrets.
6. Health check: `backend/app.js` split from `server.js`; `GET /api/health` now returns DB state, uptime and returns 503 when the DB is not connected. Error middleware logs method, URL and stack.
7. Seed safety: `backend/utils/seed.js` is safe by default (keeps existing records, skips duplicates); `--reset` / `npm run seed:reset` wipes and rebuilds. Demo student list moved to `backend/utils/seedData.js`.
8. Frontend bundle: `frontend/src/App.jsx` lazy-loads all pages with `React.lazy` + `Suspense` and a shared loading screen.

**Other fixes**
- `frontend/src/api/index.js`: `receiptAPI.openReceipt` now fetches the receipt with the auth token as a blob and opens it (the old `window.open` had no Authorization header).
- Added `CLAUDE.md` with the rule to always update this file.

## Current Status

**Working (verified on 2026-12-18 after the latest change)**
- Super admin college selector added to the top bar. Chosen college scopes Students, Fees, Rooms and Announcements. Build and backend tests pass. UI not viewed in a browser.
- README updated with full setup, environment, test, deployment, and security notes.
- Local servers started: backend on `http://127.0.0.1:5000` (`/api/health` OK, db connected), frontend on `http://127.0.0.1:5173`.
- Opened main pages as student, warden and super admin. Checked: exports (students, fees, visitors, outings, monthly bill template all 200), document links (`/uploads/...` 200), QR tabs (StudentDetail QR Code tab and Attendance Gate QR tab), room create (warden and super admin, test rooms deleted after), leave pass (student View Pass QR + download, warden Pass button).
- Fixed warden/college admin 403 on student detail (`GET /api/students/:id`) and hid admin-only Template/Bulk Import buttons for warden.
- Local test data added while checking: Aardra S profile completed (100%), one parent, one emergency contact, one ID document, one approved leave. Two test rooms were created and deleted.
- Backend tests 14/14 pass; frontend build passes.
- Audit fixes applied; frontend build and backend tests pass after the audit.
- Room change button opens `/rooms/change` with the change form; QR scanner stops the camera on tab switch and has a Close Scanner button.
- Room request notification links now point to `/room-requests`; old links redirect there. Frontend build and backend tests pass after this change.
- `cd backend && npm test` → 10/10 tests pass against local MongoDB test DB `hostel_mgmt_test`.
- `cd frontend && npm run build` → passes; pages are split into small lazy chunks (main index chunk dropped from ~970 kB to ~270 kB).
- Backend dev server: `http://localhost:5000`, MongoDB connected; `/api/health` returns `{ status: 'OK', db: 'connected' }`.
- Frontend dev server: `http://localhost:5173`.
- Seeded logins: `superadmin@hostel.com` / `Admin@123`, `admin@mesce.ac.in` / `Admin@123`, student `mescekt18133@mesce.lh` / `Student@123`.
- Live smoke check: seeded student profile completion is 36% (missing blood group, DOB, address, city, state, pincode, parent, emergency, document); leave apply returns 403 until complete; `GET /api/rooms` returns 20 rooms with occupant info for occupied rooms.
- **Not viewed in a browser:** the new UI (top progress bar, profile editor, room detail modal, eye-button modal) was not visually checked. The frontend builds and the APIs it calls were tested. Open the app to confirm the layout.

**Deployment (verified 2026-12-18)**
- Live: `http://172.198.141.214` (Nginx root `/var/www/hostelos/frontend/dist`). PM2 process `hostel-backend` runs online with cwd `/var/www/hostelos`.
- `http://172.198.141.214/api/health` returns `{"status":"OK","db":"connected"}`.
- Server is on commit `07c88762` (next deploy verifies the new commit). Push to `main` runs GitHub Actions deploy (frontend built on runner, copied to server, backend pulled and restarted).
- Old `~/HostelOS` copy removed from the server; only `/var/www/hostelos` remains.

**Known notes**
- **Action required on Azure VM before enabling college Razorpay:** Add a strong random `ENCRYPTION_KEY` to `/var/www/hostelos/backend/.env`, back it up in a password manager (losing it requires re-entering every college's Razorpay secrets), and run `pm2 restart hostel-backend --update-env`.
- `backend/.env` is untracked and must exist on the server at `/var/www/hostelos/backend/.env`.

- Seeded students (e.g. `mescekt18133@mesce.lh` / `Student@123`) start with low profile completion and must fill their profile from `/profile` before major actions.
- Shell environment may export `PORT=0`; `server.js` now ignores that and uses port 5000.
- Unit/API tests need MongoDB running at `localhost:27017` (or set `MONGO_URI_TEST`).
- Demo passwords in seed output are configurable through env vars but still have defaults for local demos.
