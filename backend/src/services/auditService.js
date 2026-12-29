"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeAuditLog = writeAuditLog;
const firebase_1 = require("../config/firebase");
async function writeAuditLog(input) {
    try {
        const docRef = firebase_1.db.collection('auditLogs').doc();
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
    }
    catch (err) {
        console.error('[AuditLog] Failed to record audit log:', err);
    }
}
