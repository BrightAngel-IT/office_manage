export type RoleKey =
  | 'super_admin'
  | 'manager'
  | 'recruitment_officer'
  | 'document_officer'
  | 'finance_officer'
  | 'management_viewer';

export type Permission =
  | 'dashboard:view'
  | 'applicants:read'
  | 'applicants:create'
  | 'applicants:update'
  | 'applicants:delete'
  | 'applicants:export'
  | 'documents:read'
  | 'documents:upload'
  | 'documents:delete'
  | 'workflow:read'
  | 'workflow:update'
  | 'workflow:configure'
  | 'fbr:read'
  | 'fbr:write'
  | 'fbr:verify'
  | 'job_orders:read'
  | 'job_orders:write'
  | 'payments:read'
  | 'payments:create'
  | 'payments:adjust'
  | 'payments:manage_limits'
  | 'portals:read'
  | 'portals:manage'
  | 'reports:view'
  | 'reports:export'
  | 'employees:read'
  | 'employees:manage'
  | 'roles:manage'
  | 'audit:read'
  | 'settings:manage';

export interface EmployeeRecord {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  designation?: string;
  department?: string;
  role: RoleKey;
  customPermissions?: Permission[];
  deniedPermissions?: Permission[];
  isActive: boolean;
  twoFactorEnabled?: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface AuthenticatedEmployee extends EmployeeRecord {
  effectivePermissions: Permission[];
}

export interface ApplicantPersonal {
  fullName: string;
  nicNumber: string;
  dateOfBirth: string;
  gender: 'male' | 'female' | 'other';
  nationality: string;
  maritalStatus: 'single' | 'married' | 'divorced' | 'widowed';
  profilePhotoPath?: string;
}

export interface ApplicantContact {
  primaryPhone: string;
  whatsappNumber?: string;
  email?: string;
  permanentAddress: string;
  district: string;
}

export interface ApplicantPassport {
  number: string;
  issueDate?: string;
  expiryDate?: string;
  issuingAuthority?: string;
  documentId?: string;
}

export interface ApplicantEducationExperience {
  educationalQualifications?: string;
  professionalQualifications?: string;
  previousEmployment?: string;
  workExperienceYears?: number;
  skills?: string[];
  languages?: string[];
}

export interface ApplicantEmployment {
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
}

export interface ApplicantFinancialSummary {
  approvedMaxCharge: number;
  totalPayable: number;
  amountPaid: number;
  outstandingBalance: number;
  currency: string;
  feeSourceNote?: string;
}

export interface ApplicantRecord {
  id: string;
  referenceNumber: string;
  personal: ApplicantPersonal;
  contact: ApplicantContact;
  passport: ApplicantPassport;
  educationExperience: ApplicantEducationExperience;
  employment: ApplicantEmployment;
  financial: ApplicantFinancialSummary;
  currentStage: string;
  currentStageUpdatedAt: string;
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  internalNotes?: string;
  isArchived: boolean;
  searchKeywords: string[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

declare global {
  namespace Express {
    interface Request {
      employee?: AuthenticatedEmployee;
    }
  }
}
