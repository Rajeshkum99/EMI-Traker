export type LoanType =
  | 'Home Loan'
  | 'Vehicle Loan'
  | 'Personal Loan'
  | 'Education Loan'
  | 'Credit Card EMI';

export const LOAN_TYPES: LoanType[] = [
  'Home Loan',
  'Vehicle Loan',
  'Personal Loan',
  'Education Loan',
  'Credit Card EMI',
];

export interface Loan {
  id: string;
  lenderName: string;
  loanType: LoanType;
  principalAmount: number;
  annualInterestRate: number;
  tenureMonths: number;
  startDate: string; // YYYY-MM-DD
  emiDueDay: number; // 1 - 31
  paidEmis: number; // number of EMIs paid
  createdAt: string;
}

export interface AmortizationRow {
  monthIndex: number; // 1-based
  dueDateIso: string; // YYYY-MM-DD
  dateFormatted: string; // DD/MM/YYYY
  monthLabel: string; // e.g., Dec 2026
  financialYear: string; // e.g., FY 2026-27
  openingBalance: number;
  emi: number;
  principalPaid: number;
  interestPaid: number;
  closingBalance: number;
  isPaid: boolean;
}

export interface LoanSummary {
  loan: Loan;
  monthlyEmi: number;
  schedule: AmortizationRow[];
  totalPayable: number;
  totalInterest: number;
  outstandingPrincipal: number;
  remainingInterest: number;
  totalRemainingPayable: number;
  remainingMonths: number;
  paidPrincipal: number;
  paidInterest: number;
  nextEmiInterest: number;
  nextEmiPrincipal: number;
  nextClosingBalance: number;
  nextDueDateIso: string | null;
  nextDueDateFormatted: string | null;
  daysUntilDue: number | null;
  payoffDateIso: string | null;
  payoffDateFormatted: string | null;
  isClosed: boolean;
}

export type KycStatus = 'not_submitted' | 'submitted';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  fullName: string;
  phone: string;
  dob: string; // YYYY-MM-DD or ''
  city: string;
  monthlyIncome: number;
  panNumber: string;
  aadhaarLast4: string;
  address: string;
  kycStatus: KycStatus;
}

export interface AlertPreferences {
  browserNotificationsEnabled: boolean;
  emailAlertsEnabled: boolean;
  alertEmail: string;
  daysBeforeDue: number;
  lastNotifiedDate: string | null;
}

export type PrepaymentMode = 'lump_sum' | 'extra_monthly';
export type PrepaymentGoal = 'reduce_tenure' | 'reduce_emi';

export interface PrepaymentSimulationResult {
  originalMonths: number;
  newMonths: number;
  tenureReduced: number;
  originalRemainingInterest: number;
  newRemainingInterest: number;
  interestSaved: number;
  originalEmi: number;
  newEmi: number;
  emiReduced: number;
  originalPayoffFormatted: string;
  newPayoffFormatted: string;
  startingPrincipal: number;
  lumpSumApplied: number;
}

export type AppTab = 'dashboard' | 'loans' | 'calendar' | 'simulate' | 'schedule';
