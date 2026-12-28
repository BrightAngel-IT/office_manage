import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ApplicantsPage } from '@/pages/ApplicantsPage';
import { ApplicantProfilePage } from '@/pages/ApplicantProfilePage';
import { DocumentsPage } from '@/pages/DocumentsPage';
import { WorkflowPage } from '@/pages/WorkflowPage';
import { FbrPage } from '@/pages/FbrPage';
import { JobOrdersPage } from '@/pages/JobOrdersPage';
import { PaymentsPage } from '@/pages/PaymentsPage';
import { PortalsPage } from '@/pages/PortalsPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { NotificationsPage } from '@/pages/NotificationsPage';
import { EmployeesPage } from '@/pages/EmployeesPage';
import { AuditLogsPage } from '@/pages/AuditLogsPage';
import { SettingsPage } from '@/pages/SettingsPage';

const ProtectedRoute: React.FC<{ permission?: string; children: React.ReactNode }> = ({
  permission,
  children,
}) => {
  const { employee, loading, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Verifying employee session...
      </div>
    );
  }
  if (!employee) {
    return <Navigate to="/login" replace />;
  }
  if (permission && !hasPermission(permission)) {
    return (
      <AppLayout>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
          <h2 className="text-base font-bold text-rose-800">Access Restricted</h2>
          <p className="mt-1 text-xs text-rose-600">
            Your assigned role does not have permission to view this module.
          </p>
        </div>
      </AppLayout>
    );
  }
  return <AppLayout>{children}</AppLayout>;
};

const AppRoutes: React.FC = () => {
  const { employee, loading } = useAuth();
  return (
    <Routes>
      <Route
        path="/login"
        element={!loading && employee ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route path="/" element={<ProtectedRoute permission="dashboard:view"><DashboardPage /></ProtectedRoute>} />
      <Route path="/applicants" element={<ProtectedRoute permission="applicants:read"><ApplicantsPage /></ProtectedRoute>} />
      <Route path="/applicants/:id" element={<ProtectedRoute permission="applicants:read"><ApplicantProfilePage /></ProtectedRoute>} />
      <Route path="/documents" element={<ProtectedRoute permission="documents:read"><DocumentsPage /></ProtectedRoute>} />
      <Route path="/workflow" element={<ProtectedRoute permission="workflow:read"><WorkflowPage /></ProtectedRoute>} />
      <Route path="/fbr" element={<ProtectedRoute permission="fbr:read"><FbrPage /></ProtectedRoute>} />
      <Route path="/job-orders" element={<ProtectedRoute permission="job_orders:read"><JobOrdersPage /></ProtectedRoute>} />
      <Route path="/payments" element={<ProtectedRoute permission="payments:read"><PaymentsPage /></ProtectedRoute>} />
      <Route path="/portals" element={<ProtectedRoute permission="portals:read"><PortalsPage /></ProtectedRoute>} />
      <Route path="/reports" element={<ProtectedRoute permission="reports:view"><ReportsPage /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute permission="dashboard:view"><NotificationsPage /></ProtectedRoute>} />
      <Route path="/employees" element={<ProtectedRoute permission="employees:read"><EmployeesPage /></ProtectedRoute>} />
      <Route path="/audit-logs" element={<ProtectedRoute permission="audit:read"><AuditLogsPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute permission="settings:manage"><SettingsPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
