import { db } from '../config/firebase';
import { AuthenticatedEmployee } from '../types';

export interface AuditLogInput {
  employee: Pick<AuthenticatedEmployee, 'uid' | 'fullName' | 'email' | 'role'>;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  try {
    const docRef = db.collection('auditLogs').doc();
    await docRef.set({
      id: docRef.id,
      employeeId: input.employee.uid,
      employeeName: input.employee.fullName,
      employeeEmail: input.employee.email,
      employeeRole: input.employee.role,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      entityLabel: input.entityLabel || '',
      details: input.details || {},
      ipAddress: input.ipAddress || '',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit log:', err);
  }
}
