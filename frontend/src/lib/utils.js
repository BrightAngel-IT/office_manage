import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
export function cn(...inputs) {
    return twMerge(clsx(inputs));
}
export function formatCurrency(amount, currency = 'LKR') {
    const val = Number(amount || 0);
    return `${currency} ${val.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
export function formatDate(dateStr) {
    if (!dateStr)
        return '-';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime()))
        return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function formatDateTime(dateStr) {
    if (!dateStr)
        return '-';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime()))
        return dateStr;
    return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}
export function formatStageLabel(stage) {
    return stage
        .split('_')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
}
export function getStageBadgeStyle(stage) {
    switch (stage) {
        case 'new_applicant':
        case 'initial_registration':
            return 'bg-sky-50 text-sky-700 border-sky-200';
        case 'document_collection':
        case 'medical_examination':
        case 'police_clearance':
        case 'family_background_verification':
            return 'bg-amber-50 text-amber-700 border-amber-200';
        case 'visa_processing':
        case 'work_permit_processing':
        case 'slbfe_registration':
            return 'bg-indigo-50 text-indigo-700 border-indigo-200';
        case 'ready_for_departure':
        case 'pre_departure_preparation':
            return 'bg-blue-50 text-blue-700 border-blue-200';
        case 'departed':
        case 'post_departure_followup':
            return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        case 'rejected_cancelled':
            return 'bg-rose-50 text-rose-700 border-rose-200';
        default:
            return 'bg-slate-100 text-slate-700 border-slate-200';
    }
}
export function getRoleLabel(role) {
    return 'Office Staff';
}
export function calculateAge(dobStr) {
    if (!dobStr)
        return null;
    const dob = new Date(dobStr);
    if (Number.isNaN(dob.getTime()))
        return null;
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
        age--;
    }
    return age >= 0 ? age : null;
}
