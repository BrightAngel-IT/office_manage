# FEMS Deployment & Setup Guide (Local & Hostinger Ubuntu VPS)

## 1. Firebase Project Setup (`management-6fc0c`)
1. In the [Firebase Console](https://console.firebase.google.com/), select project **`management-6fc0c`**.
2. Enable **Authentication → Sign-in method → Email/Password** (keep public signup disabled; accounts are created via Admin SDK).
3. Enable **Cloud Firestore** (Production mode) and **Firebase Storage**.
4. Deploy the security rules and composite indexes from `firebase/`:
   ```bash
   cd firebase
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
5. Get your **Firebase Web App Config** (Project Settings → General → Your apps → Web App) and place `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID` into `frontend/.env`.

## 2. Local Development Startup
1. **Seed default roles, 16 workflow stages, 5 government portals, countries, and the initial Super Admin:**
   ```bash
   cd backend
   npm run seed
   ```
   Default initial Super Admin (override via `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`):
   - Email: `admin@brightangle.lk`
   - Password: `Admin@FEMS2026!` *(Change immediately after first login)*
2. **Start Backend API (port 4000):**
   ```bash
   cd backend
   npm run dev
   ```
3. **Start Frontend App (port 5173):**
   ```bash
   cd frontend
   npm run dev
   ```

## 3. Hostinger Ubuntu VPS Production Deployment
1. Install Docker, Docker Compose, Nginx, and Certbot on Ubuntu:
   ```bash
   sudo apt update && sudo apt install -y docker.io docker-compose-v2 nginx certbot python3-certbot-nginx
   ```
2. Copy the repository to `/opt/fems` (excluding `.env` and local credentials).
3. Place your Firebase Admin SDK JSON at `/opt/fems/secrets/firebase-adminsdk.json` (`chmod 600`).
4. Configure `/opt/fems/backend/.env` (set `CORS_ORIGIN=https://agency.example.com`) and export the `VITE_FIREBASE_*` build args in `/opt/fems/.env`.
5. Build and start containers:
   ```bash
   cd /opt/fems
   docker compose up -d --build
   ```
6. Install `/opt/fems/deploy/nginx-hostinger.conf` to `/etc/nginx/sites-available/agency.example.com`, replace `agency.example.com` with your real subdomain, enable it, and issue SSL:
   ```bash
   sudo ln -s /etc/nginx/sites-available/agency.example.com /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d agency.example.com
   ```

## 4. Encrypted Backups & PDPA Compliance
- Schedule daily automated Firestore exports to a private Google Cloud Storage bucket with CMEK/AES-256 encryption using `gcloud firestore export gs://<backup-bucket>/fems-$(date +%F)`.
- Never expose `firebase-adminsdk.json` or `.env` files in Git repositories.
- All passport, NIC, medical, police, and FBR files are stored exclusively under `private/applicants/...` in Firebase Storage and accessed via 15-minute signed URLs after RBAC checks and audit logging.
