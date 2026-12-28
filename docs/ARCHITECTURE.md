# Foreign Employment Agency Management System (FEMS) — System Architecture

## 1. Overview
FEMS is an **internal-only** enterprise web platform for Sri Lankan foreign employment agencies to manage applicants, confidential documents, recruitment workflows, Family Background Reports (FBR), job orders, financial transactions, government portal shortcuts, and compliance reporting.

- **Public / Applicant Access:** Strictly prohibited. No self-registration or public endpoints.
- **Firebase Project:** `management-6fc0c`
- **Data Privacy:** Designed in alignment with the Sri Lanka Personal Data Protection Act (PDPA). Private documents are stored exclusively in private Firebase Storage paths and served via short-lived signed URLs after server-side RBAC checks.

## 2. Repository Structure
```text
d:\Bright Angle\management\
├── backend/                     # Node.js + Express + TypeScript + Firebase Admin SDK
│   ├── src/
│   │   ├── config/              # Firebase Admin init, RBAC permissions, defaults
│   │   ├── middleware/          # Auth token verifier, RBAC guard, rate limiter, error handler
│   │   ├── routes/              # Modular REST API route handlers
│   │   ├── services/            # Audit, reference generator, notifications, exports
│   │   ├── scripts/             # Database seeder & initial Super Admin bootstrap
│   │   ├── types/               # Shared TypeScript interfaces
│   │   └── index.ts             # Express app entrypoint
│   ├── Dockerfile
│   └── package.json
├── frontend/                    # React + TypeScript + Vite + Tailwind + shadcn/ui
│   ├── src/
│   │   ├── components/          # Reusable UI primitives, layout, charts, dialogs
│   │   ├── contexts/            # AuthContext (Firebase Auth + employee profile/RBAC)
│   │   ├── lib/                 # Firebase client config, Axios API client, formatters
│   │   ├── pages/               # Full module pages (Dashboard, Applicants, Profile, etc.)
│   │   ├── types/               # Frontend TypeScript types
│   │   └── App.tsx              # Router & RBAC route guards
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── firebase/                    # Firestore rules, Storage rules, composite indexes
├── deploy/                      # Hostinger VPS Nginx reverse proxy & backup scripts
├── docs/                        # Architecture & Deployment guides
└── docker-compose.yml           # Production multi-container orchestration
```

## 3. Firestore Data Model
| Collection | Purpose | Key Indexes / Notes |
|---|---|---|
| `employees` | Internal staff profiles, role, active status, custom permission overrides | Indexed by `role`, `isActive`, `email` |
| `roles` | Configurable RBAC role definitions (6 roles) & permission arrays | Doc ID = role key (`super_admin`, etc.) |
| `applicants` | Core applicant records with unique ref (`TE-FE-YYYY-NNNNN`) | Indexed by `referenceNumber`, `nicNumber`, `passport.number`, `currentStage`, `employment.destinationCountry`, `assignedOfficerId` |
| `applicantFamilyMembers` | Spouse, children, parents, emergency contacts | Indexed by `applicantId` |
| `applicantDocuments` | Document metadata, category (18 types), version history, issue/expiry dates, Storage path | Indexed by `applicantId`, `category`, `expiryDate`, `isLatest` |
| `countries` | Configured destination countries & default currency/rules | Doc ID = ISO code |
| `employers` | Foreign employers & agency contacts | Indexed by `country`, `isActive` |
| `jobOrders` | Job orders, vacancies, salary, expiry, approved SLBFE fee limit | Indexed by `country`, `status`, `expiryDate` |
| `jobApplications` | Assignment links between applicants and job orders | Indexed by `jobOrderId`, `applicantId` |
| `applicationStages` | Configurable recruitment workflow stages (16 defaults, overridable by country/category) | Indexed by `order`, `country` |
| `applicationHistory` | Immutable stage transitions, comments, employee attribution | Indexed by `applicantId`, `changedAt` |
| `familyBackgroundReports` | FBR applicability, eligibility, child care plan, verification status | Indexed by `applicantId`, `verificationStatus` |
| `medicalRecords` | Medical center, test date, result, expiry date | Indexed by `applicantId`, `expiryDate` |
| `policeClearanceRecords` | Police station, issue/expiry dates, status | Indexed by `applicantId`, `expiryDate` |
| `payments` | Immutable payment transactions, method, receipt number, milestones | Indexed by `applicantId`, `paymentDate`, `type` |
| `paymentAdjustments` | Reversals, refunds, and fee limit adjustments (never mutates old payments) | Indexed by `applicantId`, `originalPaymentId` |
| `receipts` | Generated receipt & invoice records | Indexed by `receiptNumber`, `applicantId` |
| `governmentPortals` | Configurable external official links (SLBFE, Police, Immigration, MFA) | Indexed by `category`, `order` |
| `notifications` | System alerts for expirations, missing docs, overdue stages, pending payments | Indexed by `isRead`, `severity`, `createdAt` |
| `auditLogs` | Immutable employee activity & security audit log | Indexed by `employeeId`, `action`, `timestamp` |
| `systemSettings` | Atomic counters, FBR eligibility rules, agency profile, retention policies | Doc ID = setting key |

## 4. Security & RBAC Design
1. **Authentication:** Firebase Authentication (Email/Password) with no public signup. Employees are created exclusively by Super Admin / authorized Managers via Firebase Admin SDK.
2. **Authorization:** Every API request verifies the Firebase ID Token via Admin SDK, loads the employee record from Firestore, confirms `isActive === true`, and enforces granular permissions (`applicants:read`, `payments:create`, `payments:manage_limits`, `documents:delete`, etc.).
3. **Private Documents:** All files are uploaded through the authenticated backend to `private/applicants/{applicantId}/{category}/v{version}_{uuid}_{filename}`. Downloads and previews use 15-minute signed URLs generated only after RBAC verification and logged to `auditLogs`.
4. **Financial Immutability:** Payments cannot be edited or deleted. Corrections require a logged `paymentAdjustments` reversal/refund entry. Exceeding the job order / SLBFE approved maximum fee triggers a clear warning and audit flag.
