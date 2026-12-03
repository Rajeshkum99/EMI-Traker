import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, Check, FileDown, Plus } from 'lucide-react';
import { LoanSummary } from '../types/loan';
import { formatINR, getIndianFinancialYear, getTodayIso, parseIsoDate } from '../utils/formatters';
import { downloadAmortizationSchedulePdf } from '../utils/pdfSchedule';

interface ScheduleTabProps {
  summaries: LoanSummary[];
  onOpenAddLoan: () => void;
}

export function ScheduleTab({ summaries, onOpenAddLoan }: ScheduleTabProps) {
  const [selectedLoanId, setSelectedLoanId] = useState<string>(summaries[0]?.loan.id ?? '');

  const resolvedLoan =
    summaries.find((s) => s.loan.id === selectedLoanId) ?? summaries[0] ?? null;

  const financialYears = useMemo(() => {
    if (!resolvedLoan) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const row of resolvedLoan.schedule) {
      if (!seen.has(row.financialYear)) {
        seen.add(row.financialYear);
        list.push(row.financialYear);
      }
    }
    return list;
  }, [resolvedLoan]);

  const currentFy = useMemo(() => {
    const today = parseIsoDate(getTodayIso());
    return getIndianFinancialYear(today.year, today.month);
  }, []);

  const [selectedFy, setSelectedFy] = useState<string>(currentFy);
  const [pdfDownloaded, setPdfDownloaded] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  if (!resolvedLoan) {
    return (
      <div className="px-4 py-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 mx-auto flex items-center justify-center">
            <CalendarRange className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900">
              No amortization schedule available
            </h2>
            <p className="text-xs text-slate-600">
              Add a loan to view its month-by-month Indian Financial Year repayment table.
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

  const effectiveFy =
    selectedFy === 'ALL' || financialYears.includes(selectedFy)
      ? selectedFy
      : financialYears.includes(currentFy)
        ? currentFy
        : financialYears[0] ?? 'ALL';

  const visibleRows =
    effectiveFy === 'ALL'
      ? resolvedLoan.schedule
      : resolvedLoan.schedule.filter((r) => r.financialYear === effectiveFy);

  const fyTotalEmi = visibleRows.reduce((sum, r) => sum + r.emi, 0);
  const fyTotalPrincipal = visibleRows.reduce((sum, r) => sum + r.principalPaid, 0);
  const fyTotalInterest = visibleRows.reduce((sum, r) => sum + r.interestPaid, 0);
  const periodLabel = effectiveFy === 'ALL' ? 'All Years' : effectiveFy;

  const handleDownloadPdf = () => {
    if (visibleRows.length === 0) return;
    downloadAmortizationSchedulePdf({
      summary: resolvedLoan,
      rows: visibleRows,
      periodLabel,
    });
    setPdfDownloaded(true);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setPdfDownloaded(false);
    }, 2500);
  };

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Header Row with PDF Download Action */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Repayment Schedule
          </h2>
          <p className="text-xs text-slate-500">
            Month-by-month EMI, principal &amp; interest
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={visibleRows.length === 0}
          className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shrink-0 whitespace-nowrap active:scale-[0.98] disabled:opacity-50 ${
            pdfDownloaded
              ? 'bg-emerald-700 text-white'
              : 'bg-slate-900 hover:bg-slate-800 text-white'
          }`}
        >
          {pdfDownloaded ? (
            <>
              <Check className="w-4 h-4" />
              PDF Saved
            </>
          ) : (
            <>
              <FileDown className="w-4 h-4" />
              Download PDF
            </>
          )}
        </button>
      </div>

      {/* Pickers Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="sched-loan-select" className="block text-xs font-semibold text-slate-700">
            Select Loan
          </label>
          <select
            id="sched-loan-select"
            value={resolvedLoan.loan.id}
            onChange={(e) => setSelectedLoanId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {summaries.map((item) => (
              <option key={item.loan.id} value={item.loan.id}>
                {item.loan.lenderName} — {item.loan.loanType}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sched-fy-select" className="block text-xs font-semibold text-slate-700">
            Indian Financial Year (Apr–Mar)
          </label>
          <select
            id="sched-fy-select"
            value={effectiveFy}
            onChange={(e) => setSelectedFy(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {financialYears.map((fy) => (
              <option key={fy} value={fy}>
                {fy} (Apr – Mar)
              </option>
            ))}
            <option value="ALL">All Years ({resolvedLoan.schedule.length} months)</option>
          </select>
        </div>
      </div>

      {/* FY Totals Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-3">
          <p className="text-[11px] text-slate-500">Total EMI</p>
          <p className="font-mono tabular-nums text-xs font-bold text-slate-900 mt-0.5 truncate">
            {formatINR(fyTotalEmi)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3">
          <p className="text-[11px] text-slate-500">Principal Paid</p>
          <p className="font-mono tabular-nums text-xs font-bold text-emerald-700 mt-0.5 truncate">
            {formatINR(fyTotalPrincipal)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3">
          <p className="text-[11px] text-slate-500">Interest Paid</p>
          <p className="font-mono tabular-nums text-xs font-bold text-amber-700 mt-0.5 truncate">
            {formatINR(fyTotalInterest)}
          </p>
        </div>
      </div>

      {/* Scrollable Amortization Schedule Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full border-collapse text-left min-w-[560px]">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
              <tr className="text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 pl-3.5 pr-2 whitespace-nowrap">Month</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Opening</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">EMI</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Principal</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Interest</th>
                <th className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap">Closing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {visibleRows.map((row) => (
                <tr
                  key={row.monthIndex}
                  className={row.isPaid ? 'bg-emerald-50/35' : 'hover:bg-slate-50/70'}
                >
                  <td className="py-2.5 pl-3.5 pr-2 whitespace-nowrap">
                    <div className="font-medium text-slate-900 flex items-center gap-1.5">
                      <span>{row.monthLabel}</span>
                      {row.isPaid && (
                        <span className="text-[10px] font-semibold text-emerald-700">Paid</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {row.dateFormatted}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatINR(row.openingBalance)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {formatINR(row.emi)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-medium text-emerald-700 whitespace-nowrap">
                    {formatINR(row.principalPaid)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-medium text-amber-700 whitespace-nowrap">
                    {formatINR(row.interestPaid)}
                  </td>
                  <td className="py-2.5 pl-2 pr-3.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {formatINR(row.closingBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
