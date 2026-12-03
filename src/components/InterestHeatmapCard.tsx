import { useMemo, useState } from 'react';
import { ArrowRight, Flame } from 'lucide-react';
import { LoanSummary } from '../types/loan';
import { formatINR } from '../utils/formatters';
import {
  HeatTier,
  LoanInterestIntensity,
  computeLoanInterestIntensity,
  getHeatTierFromValue,
} from '../utils/marketBenchmarks';

interface InterestHeatmapCardProps {
  activeLoans: LoanSummary[];
  onSimulateLoan: (loanId: string) => void;
}

function getCellStyles(tier: HeatTier): string {
  switch (tier) {
    case 'critical':
      return 'bg-rose-600 text-white border border-rose-700';
    case 'high':
      return 'bg-rose-100 text-rose-950 border border-rose-300/90';
    case 'elevated':
      return 'bg-amber-100 text-amber-950 border border-amber-300/80';
    case 'moderate':
      return 'bg-amber-50 text-amber-900 border border-amber-200/80';
    default:
      return 'bg-emerald-50 text-emerald-900 border border-emerald-200/80';
  }
}

export function InterestHeatmapCard({
  activeLoans,
  onSimulateLoan,
}: InterestHeatmapCardProps) {
  const intensities = useMemo<LoanInterestIntensity[]>(() => {
    return activeLoans
      .map(computeLoanInterestIntensity)
      .sort((a, b) => b.intensityScore - a.intensityScore);
  }, [activeLoans]);

  const [selectedId, setSelectedId] = useState<string>('');

  if (intensities.length === 0) return null;

  const focused =
    intensities.find((item) => item.summary.loan.id === selectedId) ?? intensities[0];

  const spreadSign = focused.rateSpreadVsMarket > 0 ? '+' : '';

  return (
    <section
      aria-label="Interest intensity heatmap"
      className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5"
    >
      {/* Header + 5-step Heat Scale Legend */}
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-rose-600 shrink-0" />
              Interest-Intensity Heatmap
            </h2>
            <p className="text-xs text-slate-500">
              Interest drag vs. principal &amp; 2026 India bank rates
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0 pt-0.5" aria-label="Intensity scale from low to high">
            <span className="text-[10px] text-slate-500 mr-0.5">Low</span>
            <span className="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-200" />
            <span className="w-3 h-3 rounded-sm bg-amber-50 border border-amber-200" />
            <span className="w-3 h-3 rounded-sm bg-amber-200 border border-amber-300" />
            <span className="w-3 h-3 rounded-sm bg-rose-200 border border-rose-300" />
            <span className="w-3 h-3 rounded-sm bg-rose-600" />
            <span className="text-[10px] text-slate-500 ml-0.5">High</span>
          </div>
        </div>
      </div>

      {/* Column Headers */}
      <div className="grid grid-cols-[1.2fr_1fr_1fr_1fr] gap-1.5 text-[10px] font-semibold text-slate-500 px-0.5">
        <span>Loan</span>
        <span className="text-center">Int / Prin</span>
        <span className="text-center">EMI Burn</span>
        <span className="text-center">vs Market</span>
      </div>

      {/* Heatmap Matrix Rows */}
      <div className="space-y-2">
        {intensities.map((item) => {
          const isFocused = item.summary.loan.id === focused.summary.loan.id;
          const ratioTier = getHeatTierFromValue(Math.min(100, item.interestToPrincipalPct));
          const emiTier = getHeatTierFromValue(item.monthlyEmiInterestSharePct);
          const spreadTier = getHeatTierFromValue(
            Math.max(0, Math.min(100, 38 + item.rateSpreadVsMarket * 28))
          );
          const itemSpreadPrefix = item.rateSpreadVsMarket > 0 ? '+' : '';

          return (
            <button
              key={item.summary.loan.id}
              type="button"
              onClick={() => setSelectedId(item.summary.loan.id)}
              aria-pressed={isFocused}
              className={`w-full min-h-[48px] grid grid-cols-[1.2fr_1fr_1fr_1fr] gap-1.5 items-center p-1.5 rounded-xl border text-left transition-all ${
                isFocused
                  ? 'border-slate-900 bg-slate-50/90'
                  : 'border-slate-100 bg-white hover:bg-slate-50/60'
              }`}
            >
              <div className="min-w-0 pr-1">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {item.summary.loan.lenderName}
                </p>
                <p className="text-[10px] text-slate-500 truncate">
                  {item.summary.loan.annualInterestRate.toFixed(2)}% · {item.heatLabel}
                </p>
              </div>

              <div
                className={`h-10 rounded-lg flex flex-col items-center justify-center px-1 ${getCellStyles(ratioTier)}`}
              >
                <span className="font-mono tabular-nums text-xs font-bold leading-none">
                  {item.interestToPrincipalPct.toFixed(0)}%
                </span>
                <span className="text-[9px] opacity-85 mt-0.5 leading-none">drag</span>
              </div>

              <div
                className={`h-10 rounded-lg flex flex-col items-center justify-center px-1 ${getCellStyles(emiTier)}`}
              >
                <span className="font-mono tabular-nums text-xs font-bold leading-none">
                  {item.monthlyEmiInterestSharePct.toFixed(0)}%
                </span>
                <span className="text-[9px] opacity-85 mt-0.5 leading-none">of EMI</span>
              </div>

              <div
                className={`h-10 rounded-lg flex flex-col items-center justify-center px-1 ${getCellStyles(spreadTier)}`}
              >
                <span className="font-mono tabular-nums text-xs font-bold leading-none">
                  {itemSpreadPrefix}
                  {item.rateSpreadVsMarket.toFixed(2)}%
                </span>
                <span className="text-[9px] opacity-85 mt-0.5 leading-none">
                  avg {item.benchmark.avgRate.toFixed(1)}%
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Focused Loan Actionable Market Diagnosis */}
      <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-semibold text-slate-900 truncate">
            {focused.summary.loan.lenderName} · {focused.heatLabel} Interest Drag
          </p>
          <p className="text-[11px] text-slate-600 leading-snug">
            <span className="font-mono tabular-nums font-semibold text-amber-800">
              {formatINR(focused.summary.nextEmiInterest)}/mo
            </span>{' '}
            interest ({focused.monthlyEmiInterestSharePct.toFixed(0)}% of EMI) · Market{' '}
            {focused.benchmark.loanType}:{' '}
            <span className="font-mono tabular-nums">{focused.benchmark.label}</span> (
            {spreadSign}
            {focused.rateSpreadVsMarket.toFixed(2)}% vs avg)
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSimulateLoan(focused.summary.loan.id)}
          className="min-h-[40px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors"
        >
          Prepay
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
