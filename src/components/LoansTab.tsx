import { useState, FormEvent } from 'react';
import {
  Briefcase,
  Car,
  CreditCard,
  GraduationCap,
  Home,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { LOAN_TYPES, Loan, LoanSummary, LoanType } from '../types/loan';
import {
  formatDateDDMMYYYY,
  formatINR,
  getOrdinalDay,
  getTodayIso,
  parseIsoDate,
} from '../utils/formatters';
import {
  calculateReducingBalanceEmi,
  detectLoanTypeFromLender,
  getFirstEmiMonth,
} from '../utils/loanEngine';
import { QuickEmiCalculator } from './QuickEmiCalculator';

interface LoansTabProps {
  summaries: LoanSummary[];
  onSaveLoan: (loan: Loan, isNew: boolean) => void;
  onDeleteLoan: (loanId: string) => void;
  formOpenSignal: number;
}

interface LoanFormState {
  id?: string;
  lenderName: string;
  loanType: LoanType;
  principalAmount: string;
  annualInterestRate: string;
  tenureMonths: string;
  startDate: string;
  emiDueDay: string;
  paidEmis: string;
  createdAt?: string;
}

const EMPTY_FORM: LoanFormState = {
  lenderName: '',
  loanType: 'Home Loan',
  principalAmount: '1000000',
  annualInterestRate: '8.75',
  tenureMonths: '120',
  startDate: getTodayIso(),
  emiDueDay: '5',
  paidEmis: '0',
};

function getLoanIcon(type: LoanType) {
  switch (type) {
    case 'Home Loan':
      return Home;
    case 'Vehicle Loan':
      return Car;
    case 'Education Loan':
      return GraduationCap;
    case 'Credit Card EMI':
      return CreditCard;
    default:
      return Briefcase;
  }
}

export function LoansTab({
  summaries,
  onSaveLoan,
  onDeleteLoan,
  formOpenSignal,
}: LoansTabProps) {
  const [filterType, setFilterType] = useState<'All' | LoanType>('All');
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [lastSignal, setLastSignal] = useState(formOpenSignal);
  const [form, setForm] = useState<LoanFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [hasManuallySelectedType, setHasManuallySelectedType] = useState(false);

  if (formOpenSignal !== lastSignal) {
    setLastSignal(formOpenSignal);
    setForm({ ...EMPTY_FORM, startDate: getTodayIso() });
    setHasManuallySelectedType(false);
    setFormError(null);
    setIsSheetOpen(true);
  }

  const openAddSheet = () => {
    setForm({ ...EMPTY_FORM, startDate: getTodayIso() });
    setHasManuallySelectedType(false);
    setFormError(null);
    setIsSheetOpen(true);
  };

  const openAddSheetWithDraft = (draft: {
    principalAmount: number;
    annualInterestRate: number;
    tenureMonths: number;
  }) => {
    setForm({
      ...EMPTY_FORM,
      principalAmount: String(draft.principalAmount),
      annualInterestRate: String(draft.annualInterestRate),
      tenureMonths: String(draft.tenureMonths),
      startDate: getTodayIso(),
    });
    setHasManuallySelectedType(false);
    setFormError(null);
    setIsSheetOpen(true);
  };

  const openEditSheet = (loan: Loan) => {
    setForm({
      id: loan.id,
      lenderName: loan.lenderName,
      loanType: loan.loanType,
      principalAmount: String(loan.principalAmount),
      annualInterestRate: String(loan.annualInterestRate),
      tenureMonths: String(loan.tenureMonths),
      startDate: loan.startDate,
      emiDueDay: String(loan.emiDueDay),
      paidEmis: String(loan.paidEmis),
      createdAt: loan.createdAt,
    });
    setHasManuallySelectedType(true);
    setFormError(null);
    setIsSheetOpen(true);
  };

  const estimatePaidEmisFromDate = () => {
    const tenure = Math.max(1, Math.round(Number(form.tenureMonths) || 0));
    const dueDay = Math.min(31, Math.max(1, Math.round(Number(form.emiDueDay) || 5)));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) return;
    const firstMonth = getFirstEmiMonth(form.startDate, dueDay);
    const today = parseIsoDate(getTodayIso());
    const monthsDiff =
      (today.year - firstMonth.year) * 12 +
      (today.month - firstMonth.month) +
      (today.day > dueDay ? 1 : 0);
    const clamped = Math.max(0, Math.min(tenure, monthsDiff));
    setForm((prev) => ({ ...prev, paidEmis: String(clamped) }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const lender = form.lenderName.trim();
    const principal = Number(form.principalAmount);
    const rate = Number(form.annualInterestRate);
    const tenure = Math.round(Number(form.tenureMonths));
    const dueDay = Math.round(Number(form.emiDueDay));
    const paid = Math.round(Number(form.paidEmis || 0));

    if (!lender) {
      setFormError('Please enter a lender or bank name.');
      return;
    }
    if (!Number.isFinite(principal) || principal < 1000) {
      setFormError('Loan amount must be at least ₹1,000.');
      return;
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 60) {
      setFormError('Annual interest rate must be between 0% and 60%.');
      return;
    }
    if (!Number.isFinite(tenure) || tenure < 1 || tenure > 480) {
      setFormError('Tenure must be between 1 and 480 months.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) {
      setFormError('Please enter a valid start date.');
      return;
    }
    if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31) {
      setFormError('EMI due day must be between 1 and 31.');
      return;
    }
    if (!Number.isFinite(paid) || paid < 0 || paid > tenure) {
      setFormError(`Paid EMIs must be between 0 and ${tenure}.`);
      return;
    }

    const isNew = !form.id;
    const loanRecord: Loan = {
      id: form.id ?? crypto.randomUUID(),
      lenderName: lender,
      loanType: form.loanType,
      principalAmount: Math.round(principal),
      annualInterestRate: Number(rate.toFixed(2)),
      tenureMonths: tenure,
      startDate: form.startDate,
      emiDueDay: dueDay,
      paidEmis: paid,
      createdAt: form.createdAt ?? new Date().toISOString(),
    };

    onSaveLoan(loanRecord, isNew);
    setIsSheetOpen(false);
  };

  const filteredSummaries =
    filterType === 'All'
      ? summaries
      : summaries.filter((s) => s.loan.loanType === filterType);

  const previewPrincipal = Number(form.principalAmount) || 0;
  const previewRate = Number(form.annualInterestRate) || 0;
  const previewTenure = Math.max(1, Math.round(Number(form.tenureMonths) || 0));
  const previewEmi = calculateReducingBalanceEmi(previewPrincipal, previewRate, previewTenure);
  const previewTotalPayable = previewEmi * previewTenure;
  const previewTotalInterest = Math.max(0, previewTotalPayable - previewPrincipal);
  const detectedLoanType = !form.id ? detectLoanTypeFromLender(form.lenderName) : null;
  const isAutoDetectedType =
    !form.id && !hasManuallySelectedType && detectedLoanType === form.loanType;

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Header Row + Filter Bar */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Loan Portfolio ({summaries.length})
          </h2>
          <p className="text-xs text-slate-500">Add, edit, or remove active loans</p>
        </div>
        <button
          type="button"
          onClick={openAddSheet}
          className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-semibold flex items-center gap-1.5 transition-all shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Loan
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter loans by type"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
      >
        <button
          type="button"
          onClick={() => setFilterType('All')}
          className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            filterType === 'All'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
          }`}
        >
          All
        </button>
        {LOAN_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setFilterType(type)}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              filterType === type
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            {type}
          </button>
        ))}
      </div>

      {/* Standalone What-If Quick EMI Calculator */}
      <QuickEmiCalculator onUseInAddLoan={openAddSheetWithDraft} />

      {/* Loan Cards */}
      {filteredSummaries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">
            {summaries.length === 0
              ? 'No loans saved yet'
              : `No ${filterType} entries found`}
          </p>
          <p className="text-xs text-slate-500">
            {summaries.length === 0
              ? 'Tap "Add Loan" above to start tracking your EMIs.'
              : 'Select "All" above or add a new loan in this category.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSummaries.map((item) => {
            const { loan } = item;
            const Icon = getLoanIcon(loan.loanType);
            const progressPct =
              loan.tenureMonths > 0
                ? Math.min(100, Math.round((loan.paidEmis / loan.tenureMonths) * 100))
                : 0;
            const isDeleting = confirmDeleteId === loan.id;

            return (
              <article
                key={loan.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5"
              >
                {/* Top Info Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                        {loan.lenderName}
                      </h3>
                      <p className="text-xs text-slate-500 truncate">
                        {loan.loanType} · {loan.annualInterestRate.toFixed(2)}% p.a. · Due{' '}
                        {getOrdinalDay(loan.emiDueDay)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      item.isClosed ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {item.isClosed ? 'Paid Off' : `${item.remainingMonths}m left`}
                  </span>
                </div>

                {/* Key Metrics Grid */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <p className="text-[11px] text-slate-500">Monthly EMI</p>
                    <p className="font-mono tabular-nums text-sm font-bold text-slate-900">
                      {formatINR(item.monthlyEmi)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Outstanding</p>
                    <p className="font-mono tabular-nums text-sm font-bold text-slate-900">
                      {formatINR(item.outstandingPrincipal)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Original</p>
                    <p className="font-mono tabular-nums text-sm font-medium text-slate-600">
                      {formatINR(loan.principalAmount)}
                    </p>
                  </div>
                </div>

                {/* Repayment Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>
                      {loan.paidEmis} of {loan.tenureMonths} EMIs paid
                    </span>
                    <span className="font-medium text-emerald-700">{progressPct}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Card Footer Actions */}
                {isDeleting ? (
                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-rose-700">
                      Delete this loan permanently?
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteLoan(loan.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[38px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Start {formatDateDDMMYYYY(loan.startDate)} · End{' '}
                      {item.payoffDateFormatted ?? '—'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditSheet(loan)}
                        aria-label={`Edit ${loan.lenderName} loan`}
                        className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs font-medium flex items-center gap-1 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(loan.id)}
                        aria-label={`Delete ${loan.lenderName} loan`}
                        className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-xs font-medium flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Bottom Sheet Modal */}
      {isSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="loan-sheet-title"
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl shadow-2xl max-h-[90dvh] flex flex-col">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3 mb-1 shrink-0" />

            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h2 id="loan-sheet-title" className="font-display text-base font-bold text-slate-900">
                {form.id ? 'Edit Loan' : 'Add New Loan'}
              </h2>
              <button
                type="button"
                onClick={() => setIsSheetOpen(false)}
                aria-label="Close loan form"
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
              {/* Live Reducing Balance EMI Preview */}
              <div className="bg-emerald-50 border border-emerald-200/80 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium text-emerald-800">
                    Calculated Monthly EMI
                  </p>
                  <p className="font-mono tabular-nums text-xl font-bold text-emerald-900">
                    {formatINR(previewEmi)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-emerald-800">Total Interest</p>
                  <p className="font-mono tabular-nums text-xs font-semibold text-amber-800">
                    {formatINR(previewTotalInterest)}
                  </p>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
                >
                  {formError}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="lender-name" className="block text-xs font-semibold text-slate-700">
                  Lender / Bank Name
                </label>
                <input
                  id="lender-name"
                  type="text"
                  required
                  placeholder="e.g., SBI, HDFC Bank, Bajaj Finserv"
                  value={form.lenderName}
                  onChange={(e) => {
                    const nextLender = e.target.value;
                    const detected = !form.id ? detectLoanTypeFromLender(nextLender) : null;
                    setForm((prev) => ({
                      ...prev,
                      lenderName: nextLender,
                      loanType:
                        !prev.id && !hasManuallySelectedType
                          ? detected ?? EMPTY_FORM.loanType
                          : prev.loanType,
                    }));
                  }}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="loan-type" className="block text-xs font-semibold text-slate-700">
                    Loan Type
                  </label>
                  {isAutoDetectedType && (
                    <span className="text-[11px] font-medium text-emerald-700">
                      Auto-detected from lender
                    </span>
                  )}
                </div>
                <select
                  id="loan-type"
                  value={form.loanType}
                  onChange={(e) => {
                    setHasManuallySelectedType(true);
                    setForm((prev) => ({ ...prev, loanType: e.target.value as LoanType }));
                  }}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {LOAN_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="loan-amount" className="block text-xs font-semibold text-slate-700">
                    Loan Amount (₹)
                  </label>
                  <input
                    id="loan-amount"
                    type="number"
                    min="1000"
                    step="1000"
                    required
                    value={form.principalAmount}
                    onChange={(e) => setForm({ ...form, principalAmount: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="interest-rate" className="block text-xs font-semibold text-slate-700">
                    Interest Rate (% p.a.)
                  </label>
                  <input
                    id="interest-rate"
                    type="number"
                    min="0"
                    max="60"
                    step="0.05"
                    required
                    value={form.annualInterestRate}
                    onChange={(e) => setForm({ ...form, annualInterestRate: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="loan-tenure" className="block text-xs font-semibold text-slate-700">
                    Tenure (Months)
                  </label>
                  <input
                    id="loan-tenure"
                    type="number"
                    min="1"
                    max="480"
                    required
                    value={form.tenureMonths}
                    onChange={(e) => setForm({ ...form, tenureMonths: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <p className="text-[11px] text-slate-500">
                    {(previewTenure / 12).toFixed(1)} years
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="emi-due-day" className="block text-xs font-semibold text-slate-700">
                    EMI Due Day (1–31)
                  </label>
                  <input
                    id="emi-due-day"
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={form.emiDueDay}
                    onChange={(e) => setForm({ ...form, emiDueDay: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <p className="text-[11px] text-slate-500">
                    Monthly on {getOrdinalDay(Math.min(31, Math.max(1, Number(form.emiDueDay) || 1)))}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="start-date" className="block text-xs font-semibold text-slate-700">
                    Start Date
                  </label>
                  <input
                    id="start-date"
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {form.startDate ? formatDateDDMMYYYY(form.startDate) : 'DD/MM/YYYY'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <label htmlFor="paid-emis" className="block text-xs font-semibold text-slate-700">
                      EMIs Paid
                    </label>
                    <button
                      type="button"
                      onClick={estimatePaidEmisFromDate}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      Auto-fill
                    </button>
                  </div>
                  <input
                    id="paid-emis"
                    type="number"
                    min="0"
                    max={previewTenure}
                    value={form.paidEmis}
                    onChange={(e) => setForm({ ...form, paidEmis: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <p className="text-[11px] text-slate-500">Out of {previewTenure}</p>
                </div>
              </div>

              <div className="pt-2 pb-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsSheetOpen(false)}
                  className="min-h-[46px] flex-1 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[46px] flex-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
                >
                  {form.id ? 'Save Changes' : 'Add Loan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
