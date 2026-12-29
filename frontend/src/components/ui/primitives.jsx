import React from 'react';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';
export const Button = React.forwardRef(({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants = {
        primary: 'bg-blue-700 text-white hover:bg-blue-800 shadow-sm',
        secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-200',
        outline: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
        destructive: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
    };
    const sizes = {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4 text-sm',
        lg: 'h-11 px-5 text-sm',
        icon: 'h-9 w-9 p-0',
    };
    return (<button ref={ref} className={cn('inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:pointer-events-none disabled:opacity-50', variants[variant], sizes[size], className)} {...props}/>);
});
Button.displayName = 'Button';
export const Card = ({ className, ...props }) => (<div className={cn('rounded-xl border border-slate-200 bg-white shadow-sm', className)} {...props}/>);
export const CardHeader = ({ className, ...props }) => (<div className={cn('flex flex-col space-y-1 p-5 pb-3', className)} {...props}/>);
export const CardTitle = ({ className, ...props }) => (<h3 className={cn('text-base font-semibold text-slate-900 tracking-tight', className)} {...props}/>);
export const CardDescription = ({ className, ...props }) => <p className={cn('text-xs text-slate-500', className)} {...props}/>;
export const CardContent = ({ className, ...props }) => (<div className={cn('p-5 pt-2', className)} {...props}/>);
export const Input = React.forwardRef(({ className, ...props }, ref) => (<input ref={ref} className={cn('flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:bg-slate-50', className)} {...props}/>));
Input.displayName = 'Input';
export const Textarea = React.forwardRef(({ className, ...props }, ref) => (<textarea ref={ref} className={cn('flex min-h-[80px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-50', className)} {...props}/>));
Textarea.displayName = 'Textarea';
export const Select = React.forwardRef(({ className, ...props }, ref) => (<select ref={ref} className={cn('flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-50', className)} {...props}/>));
Select.displayName = 'Select';
export const Label = ({ className, ...props }) => <label className={cn('block text-xs font-medium text-slate-700 mb-1', className)} {...props}/>;
export const Badge = ({ className, variant = 'default', ...props }) => {
    const styles = {
        default: 'bg-blue-50 text-blue-700 border-blue-200',
        blue: 'bg-blue-50 text-blue-700 border-blue-200',
        green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        amber: 'bg-amber-50 text-amber-700 border-amber-200',
        red: 'bg-rose-50 text-rose-700 border-rose-200',
        slate: 'bg-slate-100 text-slate-700 border-slate-200',
    };
    return (<span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium', styles[variant], className)} {...props}/>);
};
export const Skeleton = ({ className }) => (<div className={cn('animate-pulse rounded-md bg-slate-200/70', className)}/>);
export const Modal = ({ open, onClose, title, description, size = 'lg', children }) => {
    if (!open)
        return null;
    const maxW = size === 'md' ? 'max-w-lg' : size === 'xl' ? 'max-w-4xl' : 'max-w-2xl';
    return (<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className={cn('w-full rounded-xl bg-white shadow-xl border border-slate-200 max-h-[90vh] flex flex-col', maxW)}>
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5"/>
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>);
};
export const ConfirmDialog = ({ open, title, message, confirmLabel = 'Confirm', destructive, loading, onConfirm, onCancel }) => (<Modal open={open} onClose={onCancel} title={title} size="md">
    <p className="text-sm text-slate-600 mb-6">{message}</p>
    <div className="flex justify-end gap-2">
      <Button variant="outline" onClick={onCancel} disabled={loading}>
        Cancel
      </Button>
      <Button variant={destructive ? 'destructive' : 'primary'} onClick={onConfirm} disabled={loading}>
        {loading ? 'Processing...' : confirmLabel}
      </Button>
    </div>
  </Modal>);
export const EmptyState = ({ icon, title, description, action }) => (<div className="flex flex-col items-center justify-center py-12 px-4 text-center">
    <div className="mb-3 rounded-full bg-blue-50 p-3 text-blue-600">{icon}</div>
    <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
    <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>);
