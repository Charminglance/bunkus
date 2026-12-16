# 🏫 HostelOS — Girls Hostel Management System

A full-stack, production-ready, multi-tenant hostel management platform built with **Node.js + Express + MongoDB + React + Tailwind**.

---

## 📋 Feature Summary

| Module | Features |
|---|---|
| **Auth** | JWT login, role-based access, multi-tenant isolation |
| **Students** | Register, QR generation, bulk Excel import, room allocation |
| **Rooms** | Hostel → Block → Floor → Room → Bed hierarchy, occupancy tracking |
| **Attendance** | QR scan (camera), manual entry, daily roll call |
| **Leave** | Apply, warden approval, parent notification, auto late-return fines |
| **Mess** | Weekly menu editor, meal-wise attendance, headcount stats |
| **Fees** | Razorpay online payment, manual cash/cheque, bulk invoicing, fines |
| **Complaints** | Raise with photos, priority levels, assignment, rating |
| **Visitors** | Log entry/exit, ID capture, student linkage |
| **Reports** | Room occupancy, fee collection, attendance, department breakdown |
| **AI Flags** | Pattern detection: absences, late returns, overdue fees, complaint bursts |
| **Multi-tenant** | Unlimited colleges, each isolated by college_id |

---

## 👥 User Roles

| Role | Access |
|---|---|
| **Super Admin** | All colleges, all data, system-wide |
| **College Admin** | Their college: students, rooms, fees, reports |
| **Warden** | Students, attendance, leave approval, complaints, mess |
| **Student** | Own profile, leave apply, fees, complaints, mess menu |
| **Parent** | Child's leave and fee status |
| **Security Guard** | QR scanner, visitor log |

---

## 🚀 Local Development Setup

### Prerequisites
- Node.js v18+
- MongoDB (local or [MongoDB Atlas](https://cloud.mongodb.com))
- npm v9+

### Step 1 — Clone & Install

```bash
# Install all dependencies
npm run install:all
```

### Step 2 — Configure Backend

```bash
cd backend
cp .env.example .env
```

Edit `.env`:
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/hostel_mgmt

# Or MongoDB Atlas:
# MONGO_URI=mongodb+srv://user:password@cluster.mongodb.net/hostel_mgmt

JWT_SECRET=change_this_to_a_long_random_string_min_32_chars
JWT_EXPIRE=7d

RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your@gmail.com
SMTP_PASS=your_app_password   # Gmail App Password (not your login password)

FRONTEND_URL=http://localhost:5173
```

### Step 3 — Seed Database

```bash
npm run seed
```

This creates:
- Super Admin: `superadmin@hostel.com` / `Admin@123`
- College Admin: `admin@stmarys.edu` / `Admin@123`
- Warden: `warden@stmarys.edu` / `Admin@123`
- Security: `security@stmarys.edu` / `Admin@123`
- Student: `anjali@student.stmarys.edu` / `Student@123`

### Step 4 — Run Development Servers

```bash
# Terminal 1 — Backend
npm run dev:backend
# → http://localhost:5000

# Terminal 2 — Frontend
npm run dev:frontend
# → http://localhost:5173
```

---

## 🌐 Production Deployment

### Option A — VPS (DigitalOcean / AWS EC2 / Hetzner)

**1. Server setup (Ubuntu 22.04)**
```bash
# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PM2 (process manager)
sudo npm install -g pm2

# Install Nginx
sudo apt install nginx -y
```

**2. Upload project**
```bash
scp -r hostel-mgmt/ user@your-server:/var/www/hostel-mgmt
```

**3. Install & build**
```bash
cd /var/www/hostel-mgmt
npm run install:all
npm run build   # builds frontend to frontend/dist/
```

**4. Configure backend .env** (set MONGO_URI to Atlas or local MongoDB)

**5. Start backend with PM2**
```bash
cd /var/www/hostel-mgmt/backend
pm2 start server.js --name hostel-backend
pm2 save
pm2 startup
```

**6. Nginx configuration**
```nginx
# /etc/nginx/sites-available/hostel
server {
    listen 80;
    server_name yourdomain.com;

    # Serve React frontend
    root /var/www/hostel-mgmt/frontend/dist;
    index index.html;

    # Frontend routing (React SPA)
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API to Express backend
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # Serve uploaded files
    location /uploads {
        alias /var/www/hostel-mgmt/backend/uploads;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/hostel /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

**7. SSL (HTTPS) with Let's Encrypt**
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d yourdomain.com
```

---

### Option B — MongoDB Atlas (Cloud DB)

1. Go to [cloud.mongodb.com](https://cloud.mongodb.com)
2. Create a free M0 cluster
3. Create a database user
4. Whitelist your server IP (or 0.0.0.0/0 for all)
5. Copy the connection string to your `.env` MONGO_URI

---

### Option C — Docker (coming soon)

```bash
# Dockerfile and docker-compose.yml can be added on request
```

---

## 💳 Razorpay Setup

1. Sign up at [razorpay.com](https://razorpay.com)
2. Go to Settings → API Keys → Generate Test Key
3. Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to your `.env`
4. For production, complete KYC and switch to live keys
5. The Razorpay checkout script loads automatically on the Fees page

---

## 📧 Email Notifications Setup (Gmail)

1. Enable 2-Factor Authentication on your Gmail
2. Go to Google Account → Security → App Passwords
3. Generate an App Password for "Mail"
4. Use that 16-char password as `SMTP_PASS` in `.env`

Notifications are sent for:
- Late gate exit (after 10 PM)
- Leave approved/rejected
- Fee overdue reminders
- Fine imposed

---

## 📱 QR Code Attendance

Each student gets a unique QR code auto-generated at registration.

**To use:**
1. Go to **QR Scanner** page (Security Guard / Warden login)
2. Select Entry or Exit
3. Click "Start Camera Scan"
4. Point camera at student's QR code (from their profile or printed card)
5. Attendance is logged instantly

**Students** can find their QR in **My Profile → QR Code tab** and download it.

---

## 📊 API Reference (Key Endpoints)

```
POST   /api/auth/login              Login
GET    /api/auth/me                 Get current user

GET    /api/dashboard               Dashboard stats

GET    /api/students                List students (paginated)
POST   /api/students                Register student
POST   /api/students/:id/allocate   Allocate room
GET    /api/students/:id/qr         Get QR code

POST   /api/attendance/qr-scan      QR gate scan
POST   /api/attendance/daily        Mark roll call
GET    /api/attendance/logs         Get gate logs

GET    /api/leave                   List leaves
POST   /api/leave                   Apply leave
PUT    /api/leave/:id/review        Approve/reject

GET    /api/mess/menu               Weekly menu
POST   /api/mess/menu/bulk          Save week menu

GET    /api/fees/invoices           List invoices
POST   /api/fees/invoices/:id/create-order   Razorpay order
POST   /api/fees/invoices/:id/verify-payment  Verify payment

GET    /api/complaints              List complaints
POST   /api/complaints              Raise complaint

GET    /api/visitors                Today's visitors
POST   /api/visitors                Log visitor in

POST   /api/aiflags/analyze         Run AI analysis
GET    /api/reports/room-occupancy  Occupancy report
```

---

## 🗂️ Project Structure

```
hostel-mgmt/
├── backend/
│   ├── config/          db.js, razorpay.js
│   ├── middleware/       auth.js, upload.js
│   ├── models/          User, College, Infrastructure, Student, Allocation, Attendance, Operations
│   ├── routes/          auth, colleges, hostels, rooms, students, attendance, leave, mess, fees, complaints, visitors, reports, aiflags, dashboard
│   ├── utils/           seed.js, notifications.js
│   └── server.js
└── frontend/
    └── src/
        ├── api/          index.js (all API calls)
        ├── context/      AuthContext.jsx
        ├── components/   Layout, UI components
        └── pages/        Login, Dashboard, Students, StudentDetail, Rooms,
                          Attendance, Leave, Mess, Fees, Complaints, Visitors,
                          Reports, AIFlags, Colleges, QRScanner, Profile
```

---

## 🔒 Security Notes

- JWT tokens expire in 7 days (configurable)
- Multi-tenant: each query is filtered by `college_id`
- All file uploads are restricted by type and size (5MB)
- Rate limiting: 500 requests / 15 minutes per IP
- Passwords hashed with bcrypt (12 salt rounds)
- CORS restricted to `FRONTEND_URL`
- Helmet.js security headers enabled

---

## 📞 Support

Built with ❤️ for girls hostel management.
For issues or feature requests, contact your system administrator.
