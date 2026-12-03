import { useState } from 'react';
import {
  ArrowRight,
  Bell,
  CalendarCheck2,
  Check,
  Clock,
  IndianRupee,
  Plus,
  RotateCcw,
  TrendingDown,
} from 'lucide-react';
import { AlertPreferences, AppTab, LoanSummary } from '../types/loan';
import { formatCompactINR, formatINR, getTodayIso, parseIsoDate } from '../utils/formatters';
import { InterestHeatmapCard } from './InterestHeatmapCard';

interface DashboardTabProps {
  summaries: LoanSummary[];
  alertPrefs: AlertPreferences;
  onMarkPaid: (loanId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
  onSimulateLoan: (loanId: string) => void;
  onOpenAddLoan: () => void;
  onResetSample: () => void;
  onOpenAlertSettings: () => void;
}

export function DashboardTab({
  summaries,
  alertPrefs,
  onMarkPaid,
  onNavigateTab,
  onSimulateLoan,
  onOpenAddLoan,
  onResetSample,
  onOpenAlertSettings,
}: DashboardTabProps) {
  const [focusedSegment, setFocusedSegment] = useState<'all' | 'principal' | 'interest'>('all');

  if (summaries.length === 0) {
    return (
      <div className="px-4 py-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
            <IndianRupee className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900">No loans tracked yet</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Add your active Home, Car, or Personal loans to track EMIs, remaining interest, and
              prepayment savings.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={onOpenAddLoan}
              className="min-h-[44px] w-full rounded-xl bg-slate-900 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-slate-800 active:scale-[0.99] transition-all"
            >
              <Plus className="w-4 h-4" />
              Add Your First Loan
            </button>
            <button
              type="button"
              onClick={onResetSample}
              className="min-h-[44px] w-full rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-medium flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Load Sample Loans
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeLoans = summaries.filter((s) => !s.isClosed);

  const totalOutstandingPrincipal = activeLoans.reduce((sum, s) => sum + s.outstandingPrincipal, 0);
  const totalMonthlyEmi = activeLoans.reduce((sum, s) => sum + s.monthlyEmi, 0);
  const thisMonthInterest = activeLoans.reduce((sum, s) => sum + s.nextEmiInterest, 0);
  const thisMonthPrincipal = activeLoans.reduce((sum, s) => sum + s.nextEmiPrincipal, 0);
  const totalRemainingInterest = activeLoans.reduce((sum, s) => sum + s.remainingInterest, 0);
  const totalRemainingPayable = totalOutstandingPrincipal + totalRemainingInterest;

  const principalShare =
    totalRemainingPayable > 0 ? (totalOutstandingPrincipal / totalRemainingPayable) * 100 : 100;
  const interestShare = totalRemainingPayable > 0 ? 100 - principalShare : 0;

  let latestPayoffIso: string | null = null;
  let latestPayoffFormatted = 'Paid Off';
  let maxRemainingMonths = 0;

  for (const item of activeLoans) {
    if (item.remainingMonths > maxRemainingMonths) {
      maxRemainingMonths = item.remainingMonths;
    }
    if (item.payoffDateIso && (!latestPayoffIso || item.payoffDateIso > latestPayoffIso)) {
      latestPayoffIso = item.payoffDateIso;
      latestPayoffFormatted = item.payoffDateFormatted ?? 'Paid Off';
    }
  }

  const debtFreeDurationLabel = (() => {
    if (maxRemainingMonths === 0) return 'All loans cleared';
    const years = Math.floor(maxRemainingMonths / 12);
    const months = maxRemainingMonths % 12;
    if (years > 0 && months > 0) return `${years}y ${months}m left`;
    if (years > 0) return `${years}y left`;
    return `${months}m left`;
  })();

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const principalStroke = (principalShare / 100) * circumference;
  const interestStroke = circumference - principalStroke;

  const upcomingEmis = [...activeLoans].sort((a, b) => {
    if (!a.nextDueDateIso) return 1;
    if (!b.nextDueDateIso) return -1;
    return a.nextDueDateIso.localeCompare(b.nextDueDateIso);
  });

  const todayIso = getTodayIso();
  const todayParsed = parseIsoDate(todayIso);

  const alertsActive =
    alertPrefs.browserNotificationsEnabled || alertPrefs.emailAlertsEnabled;

  const getDueStatusLabel = (summary: LoanSummary) => {
    const days = summary.daysUntilDue;
    if (days === null || !summary.nextDueDateFormatted) return null;
    if (days < 0) {
      return {
        text: `Overdue ${Math.abs(days)}d · ${summary.nextDueDateFormatted}`,
        tone: 'text-rose-600 font-medium',
      };
    }
    if (days === 0) {
      return {
        text: `Due today · ${summary.nextDueDateFormatted}`,
        tone: 'text-rose-600 font-medium',
      };
    }
    if (days <= 7) {
      return {
        text: `Due in ${days}d · ${summary.nextDueDateFormatted}`,
        tone: 'text-amber-700 font-medium',
      };
    }
    return {
      text: `Due ${summary.nextDueDateFormatted}`,
      tone: 'text-slate-500',
    };
  };

  return (
    <div className="px-4 py-4 space-y-5">
      {/* 2x2 Summary KPI Grid */}
      <section aria-label="Portfolio summary" className="grid grid-cols-2 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Outstanding Principal</p>
          <p className="font-mono tabular-nums text-lg font-bold text-slate-900 tracking-tight truncate">
            {formatINR(totalOutstandingPrincipal)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {activeLoans.length} active {activeLoans.length === 1 ? 'loan' : 'loans'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Monthly EMI &amp; Interest</p>
          <p className="font-mono tabular-nums text-lg font-bold text-slate-900 tracking-tight truncate">
            {formatINR(totalMonthlyEmi)}
          </p>
          <p className="text-[11px] text-slate-600 tabular-nums truncate">
            <span className="text-amber-700 font-medium">{formatCompactINR(thisMonthInterest)} int</span>
            {' · '}
            <span className="text-emerald-700 font-medium">{formatCompactINR(thisMonthPrincipal)} prin</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Balance Needed (EMIs)</p>
          <p className="font-mono tabular-nums text-lg font-bold text-amber-700 tracking-tight truncate">
            {formatINR(totalRemainingPayable)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums truncate">
            Incl. {formatCompactINR(totalRemainingInterest)} interest
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Est. Debt-Free Date</p>
          <p className="font-mono tabular-nums text-lg font-bold text-emerald-700 tracking-tight truncate">
            {latestPayoffFormatted}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">{debtFreeDurationLabel}</p>
        </div>
      </section>

      {/* Principal vs. Interest Interactive SVG Breakdown */}
      <section
        aria-label="Principal versus interest remaining breakdown"
        className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Principal vs. Interest Remaining
            </h2>
            <p className="text-xs text-slate-500">Tap a segment to inspect remaining exposure</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('simulate')}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 whitespace-nowrap py-1.5 px-2 -mr-2 rounded-lg hover:bg-emerald-50 transition-colors"
          >
            Save interest
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {totalRemainingPayable > 0 ? (
          <>
            <div className="flex items-center gap-4">
              {/* Custom Interactive SVG Donut */}
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 140 140"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label={`Principal ${principalShare.toFixed(1)}% and Interest ${interestShare.toFixed(1)}%`}
                >
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="16"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth={focusedSegment === 'interest' ? '19' : '16'}
                    strokeDasharray={`${interestStroke} ${circumference}`}
                    strokeDashoffset={-principalStroke}
                    className="cursor-pointer transition-all duration-200"
                    opacity={focusedSegment === 'principal' ? 0.35 : 1}
                    onClick={() =>
                      setFocusedSegment((prev) => (prev === 'interest' ? 'all' : 'interest'))
                    }
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#059669"
                    strokeWidth={focusedSegment === 'principal' ? '19' : '16'}
                    strokeDasharray={`${principalStroke} ${circumference}`}
                    strokeDashoffset="0"
                    className="cursor-pointer transition-all duration-200"
                    opacity={focusedSegment === 'interest' ? 0.35 : 1}
                    onClick={() =>
                      setFocusedSegment((prev) => (prev === 'principal' ? 'all' : 'principal'))
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
                  <span className="text-[10px] font-medium text-slate-500">
                    {focusedSegment === 'principal'
                      ? 'Principal'
                      : focusedSegment === 'interest'
                        ? 'Interest'
                        : 'Total Due'}
                  </span>
                  <span className="font-mono tabular-nums text-xs font-bold text-slate-900 mt-0.5">
                    {focusedSegment === 'principal'
                      ? formatCompactINR(totalOutstandingPrincipal)
                      : focusedSegment === 'interest'
                        ? formatCompactINR(totalRemainingInterest)
                        : formatCompactINR(totalRemainingPayable)}
                  </span>
                </div>
              </div>

              {/* Interactive Breakdown Legend Rows */}
              <div className="flex-1 min-w-0 space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setFocusedSegment((prev) => (prev === 'principal' ? 'all' : 'principal'))
                  }
                  className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                    focusedSegment === 'principal'
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-slate-100 bg-slate-50/70 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-slate-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 shrink-0" />
                      Principal
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700">
                      {principalShare.toFixed(1)}%
                    </span>
                  </div>
                  <p className="font-mono tabular-nums text-sm font-bold text-slate-900 mt-0.5 truncate">
                    {formatINR(totalOutstandingPrincipal)}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFocusedSegment((prev) => (prev === 'interest' ? 'all' : 'interest'))
                  }
                  className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                    focusedSegment === 'interest'
                      ? 'border-amber-300 bg-amber-50/70'
                      : 'border-slate-100 bg-slate-50/70 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-slate-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 shrink-0" />
                      Interest
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700">
                      {interestShare.toFixed(1)}%
                    </span>
                  </div>
                  <p className="font-mono tabular-nums text-sm font-bold text-slate-900 mt-0.5 truncate">
                    {formatINR(totalRemainingInterest)}
                  </p>
                </button>
              </div>
            </div>

            {/* Per-Loan Exposure Horizontal Proportion Bars */}
            <div className="border-t border-slate-100 pt-3.5 space-y-3">
              {activeLoans.map((item) => {
                const loanTotal = item.outstandingPrincipal + item.remainingInterest;
                const loanPrinPct = loanTotal > 0 ? (item.outstandingPrincipal / loanTotal) * 100 : 100;
                return (
                  <div key={item.loan.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 truncate">
                        {item.loan.lenderName} · {item.loan.loanType}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 shrink-0">
                        {formatCompactINR(item.outstandingPrincipal)} +{' '}
                        <span className="text-amber-700">
                          {formatCompactINR(item.remainingInterest)}
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-amber-400/80 overflow-hidden flex">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${loanPrinPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="py-4 text-center space-y-1">
            <p className="text-sm font-semibold text-emerald-700">Zero remaining balance</p>
            <p className="text-xs text-slate-500">All recorded loans have been marked fully paid.</p>
          </div>
        )}
      </section>

      {/* Interest-Intensity Heatmap */}
      <InterestHeatmapCard activeLoans={activeLoans} onSimulateLoan={onSimulateLoan} />

      {/* Upcoming EMIs Section */}
      <section aria-label="Upcoming EMIs" className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">Upcoming EMIs</h2>
            <p className="text-xs text-slate-500">
              As of {String(todayParsed.day).padStart(2, '0')}/
              {String(todayParsed.month).padStart(2, '0')}/{todayParsed.year}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenAlertSettings}
              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                alertsActive
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {alertsActive ? 'Alerts On' : 'Set Alerts'}
            </button>
          </div>
        </div>

        {upcomingEmis.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-900">Debt-free milestone reached</p>
            <p className="text-xs text-slate-500">
              Every installment across your loans has been logged as paid.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
            {/* Merged Per-Month EMI, Interest & Remaining Balance Summary Strip */}
            <div className="px-4 py-3 bg-slate-50/80 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500">
                  This Month&apos;s EMI Balance Needed
                </p>
                <p className="font-mono tabular-nums text-xs font-bold text-slate-900 mt-0.5">
                  {formatINR(totalMonthlyEmi)}{' '}
                  <span className="font-normal text-slate-600">
                    ({formatINR(thisMonthPrincipal)} prin + {formatINR(thisMonthInterest)} int)
                  </span>
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] font-medium text-slate-500">Total Balance</p>
                <p className="font-mono tabular-nums text-xs font-bold text-slate-900 mt-0.5">
                  {formatCompactINR(totalRemainingPayable)}
                </p>
              </div>
            </div>

            {upcomingEmis.map((item) => {
              const dueMeta = getDueStatusLabel(item);
              const nextInstallmentNumber = item.loan.paidEmis + 1;
              return (
                <div
                  key={item.loan.id}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-sm font-semibold text-slate-900 truncate">
                        {item.loan.lenderName}
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-600 truncate">{item.loan.loanType}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        {formatINR(item.monthlyEmi)}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-amber-700 font-medium">
                        Int {formatINR(item.nextEmiInterest)}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-emerald-700 font-medium">
                        Prin {formatINR(item.nextEmiPrincipal)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                      <span>
                        EMI #{nextInstallmentNumber}/{item.loan.tenureMonths}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span>Bal. after: {formatINR(item.nextClosingBalance)}</span>
                    </div>

                    {dueMeta && (
                      <div className={`flex items-center gap-1 text-xs ${dueMeta.tone}`}>
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span className="tabular-nums">{dueMeta.text}</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onMarkPaid(item.loan.id)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-semibold flex items-center gap-1.5 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Mark Paid
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Quick Insight Footer Strip */}
      {activeLoans.length > 0 && (
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
            <p className="text-xs text-emerald-950 leading-snug">
              Test how a lump-sum or extra monthly payment cuts your interest cost.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('simulate')}
            className="min-h-[40px] px-3 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-100/60 transition-colors shrink-0 whitespace-nowrap"
          >
            Simulate
          </button>
        </div>
      )}
    </div>
  );
}
