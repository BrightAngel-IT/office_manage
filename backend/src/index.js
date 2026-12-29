"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
// Initialize Firebase Admin early
require("./config/firebase");
const auth_1 = __importDefault(require("./routes/auth"));
const employees_1 = __importDefault(require("./routes/employees"));
const roles_1 = __importDefault(require("./routes/roles"));
const dashboard_1 = __importDefault(require("./routes/dashboard"));
const applicants_1 = __importDefault(require("./routes/applicants"));
const documents_1 = __importDefault(require("./routes/documents"));
const workflow_1 = __importDefault(require("./routes/workflow"));
const fbr_1 = __importDefault(require("./routes/fbr"));
const jobOrders_1 = __importDefault(require("./routes/jobOrders"));
const payments_1 = __importDefault(require("./routes/payments"));
const portals_1 = __importDefault(require("./routes/portals"));
const notifications_1 = __importDefault(require("./routes/notifications"));
const auditLogs_1 = __importDefault(require("./routes/auditLogs"));
const reports_1 = __importDefault(require("./routes/reports"));
const settings_1 = __importDefault(require("./routes/settings"));
const app = (0, express_1.default)();
const PORT = Number(process.env.PORT || 4000);
app.set('trust proxy', 1);
app.use((0, helmet_1.default)({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim());
app.use((0, cors_1.default)({
    origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) {
            cb(null, true);
        }
        else {
            cb(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
}));
app.use(express_1.default.json({ limit: '2mb' }));
// Global API rate limiting
const apiLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down.' },
});
// Stricter rate limit on auth endpoints
const authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' },
});
app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter, auth_1.default);
// Health check (no confidential data)
app.get('/api/health', (_req, res) => {
    res.json({
        status: 'ok',
        service: 'FEMS Backend API',
        timestamp: new Date().toISOString(),
    });
});
// Protected internal modules
app.use('/api/employees', employees_1.default);
app.use('/api/roles', roles_1.default);
app.use('/api/dashboard', dashboard_1.default);
app.use('/api/applicants', applicants_1.default);
app.use('/api/documents', documents_1.default);
app.use('/api/workflow', workflow_1.default);
app.use('/api/fbr', fbr_1.default);
app.use('/api/job-orders', jobOrders_1.default);
app.use('/api/payments', payments_1.default);
app.use('/api/portals', portals_1.default);
app.use('/api/notifications', notifications_1.default);
app.use('/api/audit-logs', auditLogs_1.default);
app.use('/api/reports', reports_1.default);
app.use('/api/settings', settings_1.default);
// Global error handler
app.use((err, _req, res, _next) => {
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
