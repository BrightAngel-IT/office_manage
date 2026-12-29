# FEMS Deployment & Setup Guide (Local & Hostinger Ubuntu VPS — No Docker)

## 1. Firebase Project Setup (`management-6fc0c`)
1. In the [Firebase Console](https://console.firebase.google.com/), select project **`management-6fc0c`**.
2. Enable **Security → Authentication → Sign-in method → Email/Password** (public self-signup is disabled in FEMS; employee accounts are created via Admin SDK).
3. Ensure **Cloud Firestore** and **Firebase Storage** are enabled.
4. Deploy the security rules and composite indexes from `firebase/`:
   ```bash
   cd firebase
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
5. Put your Firebase Web App config (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`) in `frontend/.env`.

## 2. Local Development Startup
1. **Seed default roles, 16 workflow stages, 5 government portals, countries, and the initial Super Admin:**
   ```bash
   cd backend
   npm run seed
   ```
   Default initial Super Admin:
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

## 3. Hostinger Ubuntu VPS Production Deployment (Node.js + PM2 + Nginx + SSL)
1. Install Node.js 22, PM2, Nginx, and Certbot on Ubuntu:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs nginx certbot python3-certbot-nginx
   sudo npm install -g pm2
   ```
2. Clone the repository to `/var/www/fems`:
   ```bash
   sudo mkdir -p /var/www/fems
   git clone https://github.com/BrightAngel-IT/office_manage.git /var/www/fems
   ```
3. Upload your Firebase Admin SDK JSON securely to `/var/www/fems/secrets/firebase-adminsdk.json` (`chmod 600`).
4. Configure `/var/www/fems/backend/.env` (set `NODE_ENV=production`, `CORS_ORIGIN=https://agency.example.com`, and `FIREBASE_SERVICE_ACCOUNT_PATH=/var/www/fems/secrets/firebase-adminsdk.json`).
5. Build and start the **Backend** with PM2:
   ```bash
   cd /var/www/fems/backend
   npm ci
   npm run build
   pm2 start dist/index.js --name fems-backend
   pm2 save
   pm2 startup
   ```
6. Configure `/var/www/fems/frontend/.env` (set `VITE_API_URL=/api` and your `VITE_FIREBASE_*` keys) and build the **Frontend**:
   ```bash
   cd /var/www/fems/frontend
   npm ci
   npm run build
   ```
7. Copy `/var/www/fems/deploy/nginx-hostinger.conf` to `/etc/nginx/sites-available/agency.example.com`, replace `agency.example.com` with your real subdomain, enable it, and issue HTTPS SSL:
   ```bash
   sudo ln -s /etc/nginx/sites-available/agency.example.com /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d agency.example.com
   ```

## 4. Encrypted Backups & PDPA Compliance
- Schedule daily automated Firestore exports to a private Google Cloud Storage bucket with `gcloud firestore export gs://<backup-bucket>/fems-$(date +%F)`.
- Never commit `firebase-adminsdk.json` or `.env` files to Git.
- All confidential documents are stored exclusively under `private/applicants/...` in Firebase Storage and served via 15-minute signed URLs after RBAC checks and audit logging.
