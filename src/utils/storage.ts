import { AlertPreferences, LOAN_TYPES, Loan, LoanType } from '../types/loan';

const STORAGE_KEY = 'rupeeledger_loans_v1';
const ALERTS_STORAGE_KEY = 'rupeeledger_alerts_v1';

export const DEFAULT_ALERT_PREFERENCES: AlertPreferences = {
  browserNotificationsEnabled: false,
  emailAlertsEnabled: false,
  alertEmail: '',
  daysBeforeDue: 3,
  lastNotifiedDate: null,
};

export function loadAlertPreferences(): AlertPreferences {
  try {
    const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ALERT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<AlertPreferences> & {
      dailyEmailAlertsEnabled?: boolean;
    };
    const emailAlertsEnabled =
      typeof parsed.emailAlertsEnabled === 'boolean'
        ? parsed.emailAlertsEnabled
        : Boolean(parsed.dailyEmailAlertsEnabled);

    return {
      browserNotificationsEnabled: Boolean(parsed.browserNotificationsEnabled),
      emailAlertsEnabled,
      alertEmail: typeof parsed.alertEmail === 'string' ? parsed.alertEmail : '',
      daysBeforeDue:
        typeof parsed.daysBeforeDue === 'number' &&
        Number.isFinite(parsed.daysBeforeDue) &&
        parsed.daysBeforeDue >= 0 &&
        parsed.daysBeforeDue <= 30
          ? Math.round(parsed.daysBeforeDue)
          : 3,
      lastNotifiedDate:
        typeof parsed.lastNotifiedDate === 'string' ? parsed.lastNotifiedDate : null,
    };
  } catch {
    return { ...DEFAULT_ALERT_PREFERENCES };
  }
}

export function saveAlertPreferences(prefs: AlertPreferences): void {
  try {
    localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function createSampleLoans(): Loan[] {
  return [
    {
      id: 'sample-hdfc-home',
      lenderName: 'HDFC Bank',
      loanType: 'Home Loan',
      principalAmount: 4500000,
      annualInterestRate: 8.5,
      tenureMonths: 240,
      startDate: '2024-04-05',
      emiDueDay: 5,
      paidEmis: 32,
      createdAt: '2024-04-05T09:00:00.000Z',
    },
    {
      id: 'sample-icici-car',
      lenderName: 'ICICI Bank',
      loanType: 'Vehicle Loan',
      principalAmount: 950000,
      annualInterestRate: 9.2,
      tenureMonths: 60,
      startDate: '2025-05-10',
      emiDueDay: 10,
      paidEmis: 19,
      createdAt: '2025-05-10T09:00:00.000Z',
    },
  ];
}

function isValidLoanType(val: unknown): val is LoanType {
  return typeof val === 'string' && LOAN_TYPES.includes(val as LoanType);
}

export function validateLoansPayload(raw: unknown): Loan[] | null {
  if (!Array.isArray(raw)) return null;
  const validLoans: Loan[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const obj = item as Record<string, unknown>;

    if (
      typeof obj.lenderName !== 'string' ||
      !obj.lenderName.trim() ||
      !isValidLoanType(obj.loanType) ||
      typeof obj.principalAmount !== 'number' ||
      !Number.isFinite(obj.principalAmount) ||
      obj.principalAmount <= 0 ||
      typeof obj.annualInterestRate !== 'number' ||
      !Number.isFinite(obj.annualInterestRate) ||
      obj.annualInterestRate < 0 ||
      obj.annualInterestRate > 60 ||
      typeof obj.tenureMonths !== 'number' ||
      !Number.isFinite(obj.tenureMonths) ||
      obj.tenureMonths < 1 ||
      typeof obj.startDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(obj.startDate) ||
      typeof obj.emiDueDay !== 'number' ||
      !Number.isFinite(obj.emiDueDay) ||
      obj.emiDueDay < 1 ||
      obj.emiDueDay > 31
    ) {
      return null;
    }

    const paidEmis =
      typeof obj.paidEmis === 'number' && Number.isFinite(obj.paidEmis)
        ? Math.max(0, Math.min(Math.round(obj.tenureMonths), Math.round(obj.paidEmis)))
        : 0;

    validLoans.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : crypto.randomUUID(),
      lenderName: obj.lenderName.trim(),
      loanType: obj.loanType,
      principalAmount: Math.round(obj.principalAmount),
      annualInterestRate: Number(obj.annualInterestRate.toFixed(2)),
      tenureMonths: Math.round(obj.tenureMonths),
      startDate: obj.startDate,
      emiDueDay: Math.round(obj.emiDueDay),
      paidEmis,
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt.trim()
          ? obj.createdAt
          : new Date().toISOString(),
    });
  }

  return validLoans;
}

export function loadLoansFromStorage(): Loan[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      const seeded = createSampleLoans();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    const validated = validateLoansPayload(parsed);
    if (validated !== null) {
      return validated;
    }
  } catch {
    // Fall back to sample loans if localStorage is corrupted or inaccessible
  }
  const fallback = createSampleLoans();
  saveLoansToStorage(fallback);
  return fallback;
}

export function saveLoansToStorage(loans: Loan[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loans));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function buildExportPayload(loans: Loan[], alerts?: AlertPreferences): string {
  return JSON.stringify(
    {
      app: 'RupeeLedger',
      version: 1,
      exportedAt: new Date().toISOString(),
      loans,
      ...(alerts ? { alerts } : {}),
    },
    null,
    2
  );
}

export function parseImportedJson(text: string): Loan[] | null {
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      return validateLoansPayload(parsed);
    }
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { loans?: unknown }).loans)) {
      return validateLoansPayload((parsed as { loans: unknown[] }).loans);
    }
    return null;
  } catch {
    return null;
  }
}
