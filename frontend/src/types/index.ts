export type RoleKey =
  | 'super_admin'
  | 'manager'
  | 'recruitment_officer'
  | 'document_officer'
  | 'finance_officer'
  | 'management_viewer';

export interface EmployeeProfile {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  designation?: string;
  department?: string;
  role: RoleKey;
  isActive: boolean;
  twoFactorEnabled?: boolean;
  lastLoginAt?: string;
  createdAt: string;
  effectivePermissions: string[];
}

export interface Applicant {
  id: string;
  referenceNumber: string;
  personal: {
    fullName: string;
    nicNumber: string;
    dateOfBirth: string;
    gender: 'male' | 'female' | 'other';
    nationality: string;
    maritalStatus: 'single' | 'married' | 'divorced' | 'widowed';
  };
  contact: {
    primaryPhone: string;
    whatsappNumber?: string;
    email?: string;
    permanentAddress: string;
    district: string;
  };
  passport: {
    number: string;
    issueDate?: string;
    expiryDate?: string;
    issuingAuthority?: string;
  };
  educationExperience: {
    educationalQualifications?: string;
    professionalQualifications?: string;
    previousEmployment?: string;
    workExperienceYears?: number;
    skills?: string[];
    languages?: string[];
  };
  employment: {
    destinationCountry: string;
    jobCategory: string;
    employerId?: string;
    employerName?: string;
    jobOrderId?: string;
    jobOrderNumber?: string;
    expectedSalary?: number;
    salaryCurrency?: string;
    contractPeriodMonths?: number;
    assignedOfficerId?: string;
    assignedOfficerName?: string;
  };
  financial: {
    approvedMaxCharge: number;
    totalPayable: number;
    amountPaid: number;
    outstandingBalance: number;
    currency: string;
    feeSourceNote?: string;
  };
  currentStage: string;
  currentStageUpdatedAt: string;
  internalNotes?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentItem {
  id: string;
  applicantId: string;
  applicantName: string;
  applicantRef: string;
  category: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  version: number;
  isLatest: boolean;
  issueDate?: string;
  expiryDate?: string;
  notes?: string;
  uploadedByName: string;
  uploadedAt: string;
}
