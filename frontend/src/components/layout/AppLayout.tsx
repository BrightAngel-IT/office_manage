import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  FileText,
  GitBranch,
  HeartHandshake,
  Briefcase,
  CreditCard,
  Globe,
  BarChart3,
  Bell,
  ShieldCheck,
  UserCog,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  Building2,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn, getRoleLabel } from '@/lib/utils';

interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard, permission: 'dashboard:view' },
  { label: 'Applicants', path: '/applicants', icon: Users, permission: 'applicants:read' },
  { label: 'Documents', path: '/documents', icon: FileText, permission: 'documents:read' },
  { label: 'Workflow Pipeline', path: '/workflow', icon: GitBranch, permission: 'workflow:read' },
  { label: 'Family Background (FBR)', path: '/fbr', icon: HeartHandshake, permission: 'fbr:read' },
  { label: 'Job Orders', path: '/job-orders', icon: Briefcase, permission: 'job_orders:read' },
  { label: 'Payments & Finance', path: '/payments', icon: CreditCard, permission: 'payments:read' },
  { label: 'Government Portals', path: '/portals', icon: Globe, permission: 'portals:read' },
  { label: 'Reports & Analytics', path: '/reports', icon: BarChart3, permission: 'reports:view' },
  { label: 'Notifications', path: '/notifications', icon: Bell, permission: 'dashboard:view' },
  { label: 'Employees & Roles', path: '/employees', icon: UserCog, permission: 'employees:read' },
  { label: 'Audit Logs', path: '/audit-logs', icon: ShieldCheck, permission: 'audit:read' },
  { label: 'Settings', path: '/settings', icon: Settings, permission: 'settings:manage' },
];

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { employee, logout, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const visibleNav = NAV_ITEMS.filter((item) => !item.permission || hasPermission(item.permission));

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
        <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow">
            <Building2 className="h-5 w-5" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-wide text-white">FEMS</div>
              <div className="text-[10px] text-slate-400">Internal Office ERP</div>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button onClick={() => setMobileOpen(false)} className="p-1 text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            item.path === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => isMobile && setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-3">
        {(!collapsed || isMobile) && employee && (
          <div className="mb-2 rounded-lg bg-slate-800/70 px-3 py-2">
            <div className="truncate text-xs font-semibold text-white">{employee.fullName}</div>
            <div className="truncate text-[11px] text-blue-300">{getRoleLabel(employee.role)}</div>
          </div>
        )}
        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden md:block shrink-0 transition-all duration-200',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-64 shrink-0">{renderSidebarContent(true)}</div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-semibold text-slate-900">
                Foreign Employment Agency Management System
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-500">
                Internal Authorized Office Portal — Confidential
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/notifications"
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-blue-700"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
            </Link>
            <div className="hidden sm:flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
                {employee?.fullName?.slice(0, 2).toUpperCase() || 'EM'}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-semibold text-slate-900">{employee?.fullName}</div>
                <div className="text-[10px] text-slate-500">{employee?.email}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
};
