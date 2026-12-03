import { useRef, useState, ChangeEvent } from 'react';
import {
  Bell,
  CalendarPlus,
  Download,
  Mail,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AlertPreferences, Loan, LoanSummary } from '../types/loan';
import { formatDateDDMMYYYY, getTodayIso } from '../utils/formatters';
import {
  BrowserNotificationSupportState,
  buildMailtoDigestHref,
  buildUpcomingEmiIcs,
  getBrowserNotificationState,
} from '../utils/notifications';
import { buildExportPayload, parseImportedJson } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  loans: Loan[];
  summaries: LoanSummary[];
  alertPrefs: AlertPreferences;
  onToggleBrowserNotifications: () => void;
  onTestBrowserNotification: () => void;
  onTestEmailService: () => void;
  onUpdateAlertPrefs: (patch: Partial<AlertPreferences>) => void;
  onImportLoans: (loans: Loan[]) => void;
  onResetSample: () => void;
  onClearAll: () => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

const LEAD_DAY_OPTIONS = [
  { value: 0, label: 'On due date' },
  { value: 1, label: '1 day before' },
  { value: 3, label: '3 days before' },
  { value: 5, label: '5 days before' },
  { value: 7, label: '7 days before' },
];

export function SettingsDrawer({
  isOpen,
  onClose,
  loans,
  summaries,
  alertPrefs,
  onToggleBrowserNotifications,
  onTestBrowserNotification,
  onTestEmailService,
  onUpdateAlertPrefs,
  onImportLoans,
  onResetSample,
  onClearAll,
  onNotify,
}: SettingsDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  if (!isOpen) return null;

  const permissionState: BrowserNotificationSupportState = getBrowserNotificationState();
  const activeCount = summaries.filter((s) => !s.isClosed).length;

  const handleExport = () => {
    const json = buildExportPayload(loans, alertPrefs);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateTag = formatDateDDMMYYYY(getTodayIso()).replace(/\//g, '-');
    link.href = url;
    link.download = `rupeeledger-backup-${dateTag}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Backup exported as JSON');
    onClose();
  };

  const handleDownloadIcs = () => {
    const ics = buildUpcomingEmiIcs(summaries);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rupeeledger-emi-reminders.ics';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Calendar reminders (.ics) downloaded');
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsedLoans = parseImportedJson(text);
      if (!parsedLoans) {
        onNotify('Invalid JSON backup file. Please check the format.', 'error');
        return;
      }
      onImportLoans(parsedLoans);
      onClose();
    } catch {
      onNotify('Could not read the selected file.', 'error');
    }
  };

  const mailtoHref = buildMailtoDigestHref(
    alertPrefs.alertEmail,
    summaries,
    alertPrefs.daysBeforeDue
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-t-3xl shadow-2xl max-h-[90dvh] flex flex-col">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3 mb-1 shrink-0" />

        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h2 id="settings-drawer-title" className="font-display text-base font-bold text-slate-900">
              Alerts &amp; Backup Settings
            </h2>
            <p className="text-xs text-slate-500">
              {loans.length} {loans.length === 1 ? 'loan' : 'loans'} tracked
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-5 pb-6">
          {/* Install App Section */}
          <section aria-label="Install app on phone" className="space-y-2.5">
            <h3 className="font-display text-xs font-bold text-slate-500 tracking-wide">
              Mobile Installation
            </h3>
            <PWAInstallButton variant="panel" onNotify={onNotify} />
          </section>

          {/* EMI Alerts & Reminders Section */}
          <section aria-label="EMI due date alerts" className="space-y-3">
            <h3 className="font-display text-xs font-bold text-slate-500 tracking-wide">
              EMI Due Date Alerts
            </h3>

            {/* Browser Notifications Toggle */}
            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">Browser Notifications</p>
                    <p className="text-xs text-slate-500 leading-snug">
                      {permissionState === 'unsupported'
                        ? 'Not supported in this browser'
                        : permissionState === 'denied'
                          ? 'Blocked in browser site settings'
                          : alertPrefs.browserNotificationsEnabled
                            ? 'Enabled when app is opened'
                            : 'Request alert permission for due EMIs'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={alertPrefs.browserNotificationsEnabled}
                  aria-label="Toggle browser notifications"
                  disabled={permissionState === 'unsupported'}
                  onClick={onToggleBrowserNotifications}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-40 ${
                    alertPrefs.browserNotificationsEnabled ? 'bg-emerald-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition duration-200 ${
                      alertPrefs.browserNotificationsEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {alertPrefs.browserNotificationsEnabled && permissionState === 'granted' && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-xs text-emerald-700 font-medium">Permission granted</span>
                  <button
                    type="button"
                    onClick={onTestBrowserNotification}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors"
                  >
                    Send Test Alert
                  </button>
                </div>
              )}
            </div>

            {/* Email Alerts Toggle (emailAlertsEnabled) */}
            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">Daily Email Alerts</p>
                    <p className="text-xs text-slate-500 leading-snug">
                      Dispatch daily email alert service for upcoming EMIs
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={alertPrefs.emailAlertsEnabled}
                  aria-label="Toggle emailAlertsEnabled"
                  onClick={() => {
                    const next = !alertPrefs.emailAlertsEnabled;
                    onUpdateAlertPrefs({ emailAlertsEnabled: next });
                    onNotify(
                      next ? 'Daily email alerts enabled' : 'Daily email alerts paused'
                    );
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    alertPrefs.emailAlertsEnabled ? 'bg-emerald-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition duration-200 ${
                      alertPrefs.emailAlertsEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {alertPrefs.emailAlertsEnabled && (
                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <div className="space-y-1">
                    <label htmlFor="alert-email" className="block text-xs font-medium text-slate-700">
                      Recipient Email
                    </label>
                    <input
                      id="alert-email"
                      type="email"
                      placeholder="you@example.com"
                      value={alertPrefs.alertEmail}
                      onChange={(e) => onUpdateAlertPrefs({ alertEmail: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={activeCount === 0}
                      onClick={onTestEmailService}
                      className="min-h-[40px] px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-40 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Trigger
                    </button>
                    <a
                      href={mailtoHref}
                      className="min-h-[40px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Digest
                    </a>
                    <button
                      type="button"
                      disabled={activeCount === 0}
                      onClick={handleDownloadIcs}
                      className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-40 whitespace-nowrap"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      .ics
                    </button>
                  </div>
                </div>
              )}

              {/* Reminder Lead Window */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                <label htmlFor="alert-lead-days" className="text-xs font-medium text-slate-700">
                  Remind me
                </label>
                <select
                  id="alert-lead-days"
                  value={alertPrefs.daysBeforeDue}
                  onChange={(e) =>
                    onUpdateAlertPrefs({ daysBeforeDue: Number(e.target.value) })
                  }
                  className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {LEAD_DAY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Backup & Restore Section */}
          <section aria-label="Backup and restore" className="space-y-2.5">
            <h3 className="font-display text-xs font-bold text-slate-500 tracking-wide">
              Backup &amp; Restore
            </h3>

            <button
              type="button"
              onClick={handleExport}
              className="w-full min-h-[52px] px-4 py-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">Export JSON</p>
                  <p className="text-xs text-slate-500 truncate">
                    Download all loans and EMI payment progress
                  </p>
                </div>
              </div>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleFileSelected}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[52px] px-4 py-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">Import JSON</p>
                  <p className="text-xs text-slate-500 truncate">
                    Restore loans from a RupeeLedger backup file
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onResetSample();
                onClose();
              }}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center gap-3 text-left transition-colors"
            >
              <RotateCcw className="w-4 h-4 text-slate-700 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Reset Sample Data</p>
                <p className="text-xs text-slate-500">
                  Restore HDFC Home Loan &amp; ICICI Car Loan defaults
                </p>
              </div>
            </button>

            {confirmClear ? (
              <div className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-rose-800">
                  Clear all saved loans?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                      onClose();
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                  >
                    Clear All
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border border-rose-200/80 bg-white hover:bg-rose-50/70 flex items-center gap-3 text-left transition-colors"
              >
                <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-rose-700">Clear All Data</p>
                  <p className="text-xs text-slate-500">Remove every loan from local storage</p>
                </div>
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
