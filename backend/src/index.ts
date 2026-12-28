import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

dotenv.config();

// Initialize Firebase Admin early
import './config/firebase';

import authRoutes from './routes/auth';
import employeesRoutes from './routes/employees';
import rolesRoutes from './routes/roles';
import dashboardRoutes from './routes/dashboard';
import applicantsRoutes from './routes/applicants';
import documentsRoutes from './routes/documents';
import workflowRoutes from './routes/workflow';
import fbrRoutes from './routes/fbr';
import jobOrdersRoutes from './routes/jobOrders';
import paymentsRoutes from './routes/payments';
import portalsRoutes from './routes/portals';
import notificationsRoutes from './routes/notifications';
import auditLogsRoutes from './routes/auditLogs';
import reportsRoutes from './routes/reports';
import settingsRoutes from './routes/settings';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.set('trust proxy', 1);
app.use(helmet());

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        cb(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));

// Global API rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

// Stricter rate limit on auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter, authRoutes);

// Health check (no confidential data)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'FEMS Backend API',
    timestamp: new Date().toISOString(),
  });
});

// Protected internal modules
app.use('/api/employees', employeesRoutes);
app.use('/api/roles', rolesRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/applicants', applicantsRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/workflow', workflowRoutes);
app.use('/api/fbr', fbrRoutes);
app.use('/api/job-orders', jobOrdersRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/portals', portalsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/audit-logs', auditLogsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/settings', settingsRoutes);

// Global error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[FEMS API Error]', err);
  if (err?.message === 'Only PDF, JPG, JPEG, and PNG files are allowed.') {
    res.status(400).json({ error: err.message });
    return;
  }
  res.status(err?.status || 500).json({
    error: err?.message || 'Internal server error',
  });
});

app.listen(PORT, () => {
  console.log(`FEMS Backend API running on http://localhost:${PORT}`);
});
