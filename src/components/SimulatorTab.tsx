import { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, CalendarCheck, IndianRupee, Plus } from 'lucide-react';
import { LoanSummary, PrepaymentGoal, PrepaymentMode } from '../types/loan';
import { formatCompactINR, formatINR } from '../utils/formatters';
import { simulatePrepayment } from '../utils/loanEngine';

interface SimulatorTabProps {
  summaries: LoanSummary[];
  initialLoanId?: string | null;
  onOpenAddLoan: () => void;
}

const LUMP_SUM_PRESETS = [50000, 100000, 200000, 500000];
const EXTRA_MONTHLY_PRESETS = [2000, 5000, 10000, 25000];

function formatDurationMonths(months: number): string {
  if (months <= 0) return '0 mos';
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y > 0 && m > 0) return `${y}y ${m}m`;
  if (y > 0) return `${y}y`;
  return `${m}m`;
}

export function SimulatorTab({ summaries, initialLoanId, onOpenAddLoan }: SimulatorTabProps) {
  const activeLoans = useMemo(() => summaries.filter((s) => !s.isClosed), [summaries]);

  const [selectedLoanId, setSelectedLoanId] = useState<string>(
    initialLoanId || activeLoans[0]?.loan.id || ''
  );

  useEffect(() => {
    if (initialLoanId && activeLoans.some((s) => s.loan.id === initialLoanId)) {
      setSelectedLoanId(initialLoanId);
    }
  }, [initialLoanId, activeLoans]);
  const [mode, setMode] = useState<PrepaymentMode>('lump_sum');
  const [goal, setGoal] = useState<PrepaymentGoal>('reduce_tenure');
  const [amountInput, setAmountInput] = useState<string>('200000');

  const resolvedLoan =
    activeLoans.find((s) => s.loan.id === selectedLoanId) ?? activeLoans[0] ?? null;

  const handleModeChange = (nextMode: PrepaymentMode) => {
    setMode(nextMode);
    setAmountInput(nextMode === 'lump_sum' ? '200000' : '5000');
  };

  if (!resolvedLoan) {
    return (
      <div className="px-4 py-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
            <IndianRupee className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900">
              No active loans to simulate
            </h2>
            <p className="text-xs text-slate-600">
              Add an active loan to model lump-sum or extra monthly prepayments.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddLoan}
            className="min-h-[44px] w-full rounded-xl bg-slate-900 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            Add Loan
          </button>
        </div>
      </div>
    );
  }

  const numericAmount = Math.max(0, Number(amountInput) || 0);
  const maxSlider =
    mode === 'lump_sum'
      ? Math.max(50000, resolvedLoan.outstandingPrincipal)
      : Math.max(10000, resolvedLoan.monthlyEmi * 2);

  const sliderStep = mode === 'lump_sum' ? 10000 : 500;

  const result = simulatePrepayment(resolvedLoan, mode, goal, numericAmount);

  const interestSavedPct =
    result.originalRemainingInterest > 0
      ? ((result.interestSaved / result.originalRemainingInterest) * 100).toFixed(1)
      : '0.0';

  const maxMonthsBar = Math.max(1, result.originalMonths);
  const origMonthsWidthPct = 100;
  const newMonthsWidthPct = Math.max(
    result.newMonths === 0 ? 0 : 6,
    (result.newMonths / maxMonthsBar) * 100
  );

  const maxInterestBar = Math.max(1, result.originalRemainingInterest);
  const origInterestWidthPct = 100;
  const newInterestWidthPct = Math.max(
    result.newRemainingInterest === 0 ? 0 : 4,
    (result.newRemainingInterest / maxInterestBar) * 100
  );

  const presets = mode === 'lump_sum' ? LUMP_SUM_PRESETS : EXTRA_MONTHLY_PRESETS;

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Loan Selector */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="sim-loan-select" className="block text-xs font-semibold text-slate-700">
            Select Active Loan
          </label>
          <select
            id="sim-loan-select"
            value={resolvedLoan.loan.id}
            onChange={(e) => setSelectedLoanId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {activeLoans.map((item) => (
              <option key={item.loan.id} value={item.loan.id}>
                {item.loan.lenderName} — {item.loan.loanType} ({formatCompactINR(item.outstandingPrincipal)})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-0.5 tabular-nums">
          <span>
            EMI <strong className="text-slate-800 font-mono">{formatINR(resolvedLoan.monthlyEmi)}</strong>
          </span>
          <span>
            Rate <strong className="text-slate-800 font-mono">{resolvedLoan.loan.annualInterestRate}%</strong>
          </span>
          <span>
            Left <strong className="text-slate-800 font-mono">{resolvedLoan.remainingMonths}m</strong>
          </span>
        </div>
      </div>

      {/* Mode & Strategy Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        {/* Prepayment Type */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700">Prepayment Type</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => handleModeChange('lump_sum')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                mode === 'lump_sum'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              One-Time Lump-Sum
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('extra_monthly')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                mode === 'extra_monthly'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Extra Monthly EMI
            </button>
          </div>
        </div>

        {/* Bank Prepayment Strategy Toggle */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700">Prepayment Goal</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setGoal('reduce_tenure')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                goal === 'reduce_tenure'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reduce Tenure
            </button>
            <button
              type="button"
              onClick={() => setGoal('reduce_emi')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                goal === 'reduce_emi'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reduce Monthly EMI
            </button>
          </div>
        </div>

        {/* Amount Input + Slider + Presets */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="prepay-amount" className="text-xs font-semibold text-slate-700">
              {mode === 'lump_sum' ? 'Lump-Sum Amount (₹)' : 'Extra Monthly Amount (₹)'}
            </label>
            <span className="font-mono tabular-nums text-xs font-bold text-emerald-700">
              {formatINR(numericAmount)}
            </span>
          </div>

          <input
            id="prepay-amount"
            type="number"
            min="0"
            max={maxSlider}
            step={sliderStep}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />

          <input
            type="range"
            aria-label={mode === 'lump_sum' ? 'Adjust lump-sum amount' : 'Adjust extra monthly EMI'}
            min={0}
            max={maxSlider}
            step={sliderStep}
            value={Math.min(maxSlider, numericAmount)}
            onChange={(e) => setAmountInput(e.target.value)}
            className="w-full accent-emerald-600 cursor-pointer"
          />

          <div className="grid grid-cols-4 gap-1.5">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmountInput(String(preset))}
                className={`min-h-[36px] rounded-lg border text-[11px] font-mono font-semibold tabular-nums transition-colors ${
                  numericAmount === preset
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                +{formatCompactINR(preset).replace('₹', '₹')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Savings Output Cards */}
      <section aria-label="Simulation savings summary" className="grid grid-cols-2 gap-3">
        <div className="bg-emerald-600 text-white rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1 text-emerald-100 text-xs font-medium">
            <ArrowDownRight className="w-3.5 h-3.5" />
            Interest Saved
          </div>
          <p className="font-mono tabular-nums text-xl font-bold tracking-tight truncate">
            {formatINR(result.interestSaved)}
          </p>
          <p className="text-[11px] text-emerald-100 tabular-nums">
            {interestSavedPct}% of remaining interest
          </p>
        </div>

        {goal === 'reduce_tenure' ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
            <div className="flex items-center gap-1 text-slate-500 text-xs font-medium">
              <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" />
              Tenure Reduced
            </div>
            <p className="font-mono tabular-nums text-xl font-bold text-slate-900 tracking-tight">
              {result.tenureReduced} {result.tenureReduced === 1 ? 'mo' : 'mos'}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              Debt-free {result.newPayoffFormatted}
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
            <div className="flex items-center gap-1 text-slate-500 text-xs font-medium">
              <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600" />
              {mode === 'lump_sum' ? 'New Monthly EMI' : 'Avg. Base EMI'}
            </div>
            <p className="font-mono tabular-nums text-xl font-bold text-slate-900 tracking-tight truncate">
              {formatINR(result.newEmi)}
            </p>
            <p className="text-[11px] text-emerald-700 font-medium tabular-nums">
              Drops by {formatINR(result.emiReduced)}/mo
            </p>
          </div>
        )}
      </section>

      {/* Side-by-Side Comparison SVG Bars: Original vs New Payoff Timeline & Interest */}
      <section
        aria-label="Original versus new payoff timeline comparison"
        className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Original vs. New Payoff Timeline
          </h3>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {result.originalMonths}m → {result.newMonths}m
          </span>
        </div>

        {/* Custom Responsive SVG Payoff Timeline Comparison */}
        <div className="space-y-3">
          <svg
            viewBox="0 0 320 96"
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label={`Original timeline ${result.originalMonths} months versus simulated ${result.newMonths} months`}
          >
            {/* Original Timeline Bar */}
            <text x="0" y="14" className="fill-slate-600 text-[11px] font-medium">
              Original Timeline ({formatDurationMonths(result.originalMonths)} ·{' '}
              {result.originalPayoffFormatted})
            </text>
            <rect x="0" y="22" width="320" height="16" rx="8" fill="#F1F5F9" />
            <rect
              x="0"
              y="22"
              width={(origMonthsWidthPct / 100) * 320}
              height="16"
              rx="8"
              fill="#F59E0B"
            />

            {/* New Timeline Bar */}
            <text x="0" y="60" className="fill-slate-900 text-[11px] font-semibold">
              New Timeline ({formatDurationMonths(result.newMonths)} · {result.newPayoffFormatted})
            </text>
            <rect x="0" y="68" width="320" height="16" rx="8" fill="#F1F5F9" />
            <rect
              x="0"
              y="68"
              width={(newMonthsWidthPct / 100) * 320}
              height="16"
              rx="8"
              fill="#059669"
            />
          </svg>
        </div>

        {/* Interest Cost Side-by-Side Bar */}
        <div className="border-t border-slate-100 pt-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">Remaining Interest Outflow</span>
            <span className="font-mono tabular-nums text-emerald-700 font-semibold">
              -{formatINR(result.interestSaved)} saved
            </span>
          </div>

          <svg
            viewBox="0 0 320 76"
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label={`Original remaining interest ${formatINR(result.originalRemainingInterest)} versus new interest ${formatINR(result.newRemainingInterest)}`}
          >
            <text x="0" y="12" className="fill-slate-600 text-[11px] font-medium">
              Original Interest: {formatINR(result.originalRemainingInterest)}
            </text>
            <rect x="0" y="18" width="320" height="12" rx="6" fill="#F1F5F9" />
            <rect
              x="0"
              y="18"
              width={(origInterestWidthPct / 100) * 320}
              height="12"
              rx="6"
              fill="#E11D48"
              opacity="0.8"
            />

            <text x="0" y="50" className="fill-slate-900 text-[11px] font-semibold">
              With Prepayment: {formatINR(result.newRemainingInterest)}
            </text>
            <rect x="0" y="56" width="320" height="12" rx="6" fill="#F1F5F9" />
            <rect
              x="0"
              y="56"
              width={(newInterestWidthPct / 100) * 320}
              height="12"
              rx="6"
              fill="#059669"
            />
          </svg>
        </div>
      </section>
    </div>
  );
}
