import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, } from 'firebase/auth';
import { auth, isFirebaseWebConfigured } from '@/lib/firebase';
import { api } from '@/lib/api';
const AuthContext = createContext(undefined);
export const AuthProvider = ({ children }) => {
    const [firebaseUser, setFirebaseUser] = useState(null);
    const [employee, setEmployee] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const loadEmployeeProfile = useCallback(async (user) => {
        if (!user) {
            setEmployee(null);
            setLoading(false);
            return;
        }
        try {
            const res = await api.get('/auth/me');
            setEmployee(res.data.employee);
            setError(null);
        }
        catch (err) {
            const msg = err?.response?.data?.error ||
                'Unable to verify employee access. Contact your system administrator.';
            setError(msg);
            setEmployee(null);
            await signOut(auth);
        }
        finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => {
        if (!isFirebaseWebConfigured) {
            setLoading(false);
            return;
        }
        const unsub = onAuthStateChanged(auth, async (user) => {
            setFirebaseUser(user);
            await loadEmployeeProfile(user);
        });
        return () => unsub();
    }, [loadEmployeeProfile]);
    const login = async (email, password) => {
        setError(null);
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        setFirebaseUser(cred.user);
        await loadEmployeeProfile(cred.user);
        try {
            await api.post('/auth/login-event');
        }
        catch {
            // Non-blocking audit call
        }
    };
    const logout = async () => {
        await signOut(auth);
        setFirebaseUser(null);
        setEmployee(null);
    };
    const requestPasswordReset = async (email) => {
        await sendPasswordResetEmail(auth, email.trim());
    };
    const refreshProfile = async () => {
        if (auth.currentUser) {
            await loadEmployeeProfile(auth.currentUser);
        }
    };
    const hasPermission = useCallback((perm) => {
        if (!employee)
            return false;
        if (employee.role === 'super_admin')
            return true;
        return employee.effectivePermissions?.includes(perm) || false;
    }, [employee]);
    return (<AuthContext.Provider value={{
            firebaseUser,
            employee,
            loading,
            error,
            login,
            logout,
            requestPasswordReset,
            refreshProfile,
            hasPermission,
        }}>
      {children}
    </AuthContext.Provider>);
};
export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx)
        throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}
