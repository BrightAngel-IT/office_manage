import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Lock, Mail, AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { isFirebaseWebConfigured } from '@/lib/firebase';
import { Button, Card, CardContent, Input, Label } from '@/components/ui/primitives';

export const LoginPage: React.FC = () => {
  const { login, requestPasswordReset, error: authError } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        navigate('/');
      } else {
        await requestPasswordReset(email);
        setResetSent(true);
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setLocalError('Invalid email or password. Please verify your employee credentials.');
      } else if (code === 'auth/too-many-requests') {
        setLocalError('Too many failed attempts. Your login is temporarily rate-limited.');
      } else {
        setLocalError(err?.message || 'Authentication failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">FEMS Internal Portal</h1>
          <p className="mt-1 text-xs text-blue-200">
            Foreign Employment Agency Management System — Authorized Staff Only
          </p>
        </div>

        {!isFirebaseWebConfigured && (
          <div className="rounded-lg border border-amber-400/50 bg-amber-50 p-4 text-xs text-amber-900">
            <div className="flex items-start gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                Firebase Web App Config Needed
                <p className="mt-1 font-normal text-amber-800">
                  Update <code className="rounded bg-amber-100 px-1">frontend/.env</code> with{' '}
                  <code>VITE_FIREBASE_API_KEY</code> and <code>VITE_FIREBASE_APP_ID</code> from
                  Firebase Console &rarr; Project Settings &rarr; Web App (<code>management-6fc0c</code>).
                </p>
              </div>
            </div>
          </div>
        )}

        <Card className="border-slate-800/30 shadow-2xl">
          <CardContent className="p-6">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-slate-900">
                {mode === 'login' ? 'Employee Sign In' : 'Reset Employee Password'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === 'login'
                  ? 'Enter your agency email and password to access internal records.'
                  : 'Enter your registered employee email to receive a password reset link.'}
              </p>
            </div>

            {(localError || authError) && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{localError || authError}</span>
              </div>
            )}

            {resetSent && mode === 'reset' && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Password reset instructions have been sent to {email}.</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="email">Work Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    required
                    placeholder="officer@agency.lk"
                    className="pl-9"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              {mode === 'login' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <Label htmlFor="password" className="mb-0">
                      Password
                    </Label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setLocalError(null);
                        setResetSent(false);
                      }}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="password"
                      type="password"
                      required
                      placeholder="••••••••"
                      className="pl-9"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In to FEMS'
                    : 'Send Reset Link'}
              </Button>

              {mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLocalError(null);
                  }}
                  className="w-full text-center text-xs font-medium text-slate-600 hover:text-blue-700"
                >
                  Back to Employee Sign In
                </button>
              )}
            </form>

            <div className="mt-6 border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">
              Accounts are provisioned exclusively by Agency Administrators. Public registration is
              disabled.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
