import { AlertPreferences, LoanSummary } from '../types/loan';
import { formatINR } from './formatters';

export type BrowserNotificationSupportState =
  | 'unsupported'
  | 'default'
  | 'granted'
  | 'denied';

export interface EmailAlertDispatchItem {
  loanId: string;
  lenderName: string;
  loanType: string;
  emiAmount: number;
  interestPart: number;
  principalPart: number;
  dueDate: string;
}

export interface EmailAlertDispatchResult {
  dispatched: boolean;
  recipient: string;
  dispatchedAt: string;
  dueCount: number;
  totalEmiNeeded: number;
  totalInterestDue: number;
  items: EmailAlertDispatchItem[];
}

export function getBrowserNotificationState(): BrowserNotificationSupportState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationSupportState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission ?? 'denied';
  }
}

export function getDueSoonLoans(summaries: LoanSummary[], daysBeforeDue: number): LoanSummary[] {
  return summaries
    .filter((s) => !s.isClosed && s.daysUntilDue !== null && s.daysUntilDue <= daysBeforeDue)
    .sort((a, b) => (a.daysUntilDue ?? 999) - (b.daysUntilDue ?? 999));
}

export function sendBrowserEmiNotification(
  dueLoans: LoanSummary[],
  isTest = false
): boolean {
  if (getBrowserNotificationState() !== 'granted') return false;
  if (dueLoans.length === 0 && !isTest) return false;

  try {
    if (dueLoans.length === 0) {
      new Notification('RupeeLedger EMI Alerts Active', {
        body: 'You will be notified here before your upcoming EMI due dates.',
      });
      return true;
    }

    const totalDue = dueLoans.reduce((sum, s) => sum + s.monthlyEmi, 0);
    const totalInterest = dueLoans.reduce((sum, s) => sum + s.nextEmiInterest, 0);
    const first = dueLoans[0];

    const title =
      dueLoans.length === 1
        ? `EMI Due: ${first.loan.lenderName} (${formatINR(first.monthlyEmi)})`
        : `${dueLoans.length} EMIs Due Soon · ${formatINR(totalDue)}`;

    const body =
      dueLoans.length === 1
        ? `Due ${first.nextDueDateFormatted} · Interest ${formatINR(first.nextEmiInterest)} + Principal ${formatINR(first.nextEmiPrincipal)}`
        : `Total needed: ${formatINR(totalDue)} (includes ${formatINR(totalInterest)} interest). Next: ${first.loan.lenderName} on ${first.nextDueDateFormatted}.`;

    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}

/**
 * Mock notification service function simulating an email alert API dispatch
 * to accompany the browser Notification system.
 */
export async function triggerEmailAlertService(
  recipientEmail: string,
  dueLoans: LoanSummary[]
): Promise<EmailAlertDispatchResult> {
  const cleanRecipient = recipientEmail.trim() || 'unconfigured@local';
  const items: EmailAlertDispatchItem[] = dueLoans.map((s) => ({
    loanId: s.loan.id,
    lenderName: s.loan.lenderName,
    loanType: s.loan.loanType,
    emiAmount: s.monthlyEmi,
    interestPart: s.nextEmiInterest,
    principalPart: s.nextEmiPrincipal,
    dueDate: s.nextDueDateFormatted ?? '—',
  }));

  const totalEmiNeeded = items.reduce((sum, item) => sum + item.emiAmount, 0);
  const totalInterestDue = items.reduce((sum, item) => sum + item.interestPart, 0);
  const dispatchedAt = new Date().toISOString();

  const payload: EmailAlertDispatchResult = {
    dispatched: items.length > 0,
    recipient: cleanRecipient,
    dispatchedAt,
    dueCount: items.length,
    totalEmiNeeded,
    totalInterestDue,
    items,
  };

  // Simulated async placeholder API dispatch
  await new Promise((resolve) => window.setTimeout(resolve, 120));
  console.info('[RupeeLedger EmailAlertService] Triggered EMI email alert payload:', payload);

  return payload;
}

export async function dispatchDueEmiNotifications(
  prefs: AlertPreferences,
  summaries: LoanSummary[],
  fallbackEmail?: string | null
): Promise<{ browserSent: boolean; emailResult: EmailAlertDispatchResult | null }> {
  const dueSoon = getDueSoonLoans(summaries, prefs.daysBeforeDue);
  if (dueSoon.length === 0) {
    return { browserSent: false, emailResult: null };
  }

  let browserSent = false;
  if (prefs.browserNotificationsEnabled && getBrowserNotificationState() === 'granted') {
    browserSent = sendBrowserEmiNotification(dueSoon, false);
  }

  let emailResult: EmailAlertDispatchResult | null = null;
  if (prefs.emailAlertsEnabled) {
    const recipient = prefs.alertEmail.trim() || fallbackEmail || '';
    emailResult = await triggerEmailAlertService(recipient, dueSoon);
  }

  return { browserSent, emailResult };
}

export function buildMailtoDigestHref(
  email: string,
  summaries: LoanSummary[],
  daysBeforeDue: number
): string {
  const active = summaries.filter((s) => !s.isClosed);
  const dueSoon = getDueSoonLoans(active, daysBeforeDue);
  const list = dueSoon.length > 0 ? dueSoon : active;

  const totalEmi = list.reduce((sum, s) => sum + s.monthlyEmi, 0);
  const totalInterest = list.reduce((sum, s) => sum + s.nextEmiInterest, 0);
  const totalPrincipal = list.reduce((sum, s) => sum + s.nextEmiPrincipal, 0);

  const subject = encodeURIComponent(
    `RupeeLedger EMI Alert Digest — ${formatINR(totalEmi)} Due`
  );

  const lines = [
    'Upcoming EMI Payment Summary',
    '============================',
    `Total Monthly EMI Needed: ${formatINR(totalEmi)}`,
    `Interest Portion: ${formatINR(totalInterest)}`,
    `Principal Portion: ${formatINR(totalPrincipal)}`,
    '',
    ...list.map(
      (item) =>
        `• ${item.loan.lenderName} (${item.loan.loanType}): ${formatINR(item.monthlyEmi)} due ${item.nextDueDateFormatted ?? '—'} [Interest: ${formatINR(item.nextEmiInterest)}, Principal: ${formatINR(item.nextEmiPrincipal)}, Balance After: ${formatINR(item.nextClosingBalance)}]`
    ),
  ];

  const body = encodeURIComponent(lines.join('\n'));
  const to = encodeURIComponent(email.trim());
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

export function buildUpcomingEmiIcs(summaries: LoanSummary[]): string {
  const active = summaries.filter((s) => !s.isClosed && s.nextDueDateIso);
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const events = active.map((item) => {
    const dtStart = (item.nextDueDateIso ?? '').replace(/-/g, '');
    const uid = `${item.loan.id}-emi-${item.loan.paidEmis + 1}@rupeeledger`;
    const summary = `EMI Due: ${item.loan.lenderName} (${formatINR(item.monthlyEmi)})`;
    const desc = `${item.loan.loanType} EMI #${item.loan.paidEmis + 1}. Interest: ${formatINR(item.nextEmiInterest)}, Principal: ${formatINR(item.nextEmiPrincipal)}.`;

    return [
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${desc}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${summary}`,
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT',
    ].join('\r\n');
  });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RupeeLedger//EMI Alerts//EN',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}
