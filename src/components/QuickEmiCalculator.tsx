import { useState } from 'react';
import { Calculator, ChevronDown, Plus, RotateCcw } from 'lucide-react';
import { formatCompactINR, formatINR } from '../utils/formatters';
import { calculateReducingBalanceEmi } from '../utils/loanEngine';

interface QuickEmiCalculatorProps {
  onUseInAddLoan?: (draft: {
    principalAmount: number;
    annualInterestRate: number;
    tenureMonths: number;
  }) => void;
}

const AMOUNT_PRESETS = [500000, 1000000, 2500000, 5000000];
const TENURE_PRESETS = [12, 36, 60, 120, 240];

export function QuickEmiCalculator({ onUseInAddLoan }: QuickEmiCalculatorProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [amountInput, setAmountInput] = useState('1500000');
  const [rateInput, setRateInput] = useState('8.75');
  const [tenureInput, setTenureInput] = useState('120');

  const principal = Math.max(0, Math.round(Number(amountInput) || 0));
  const rate = Math.max(0, Math.min(60, Number(rateInput) || 0));
  const tenure = Math.max(1, Math.min(480, Math.round(Number(tenureInput) || 1)));

  const monthlyEmi = calculateReducingBalanceEmi(principal, rate, tenure);
  const totalPayable = monthlyEmi * tenure;
  const totalInterest = Math.max(0, totalPayable - principal);

  const principalPct = totalPayable > 0 ? (principal / totalPayable) * 100 : 100;
  const interestPct = totalPayable > 0 ? 100 - principalPct : 0;

  const handleReset = () => {
    setAmountInput('1500000');
    setRateInput('8.75');
    setTenureInput('120');
  };

  return (
    <section
      aria-label="Quick EMI Calculator"
      className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        aria-expanded={isExpanded}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Calculator className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Quick EMI Calculator
            </h3>
            <p className="text-[11px] text-slate-500 truncate">
              What-if estimator · Not saved to your loans
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!isExpanded && (
            <span className="font-mono tabular-nums text-xs font-bold text-emerald-700">
              {formatINR(monthlyEmi)}/mo
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
              isExpanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {isExpanded && (
        <div className="px-4 pb-4 pt-1 border-t border-slate-100 space-y-4">
          {/* Output Summary Strip */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-[10px] font-medium text-slate-500">Monthly EMI</p>
                <p className="font-mono tabular-nums text-sm font-bold text-emerald-700 mt-0.5 truncate">
                  {formatINR(monthlyEmi)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-500">Total Interest</p>
                <p className="font-mono tabular-nums text-sm font-bold text-amber-700 mt-0.5 truncate">
                  {formatCompactINR(totalInterest)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-500">Total Payable</p>
                <p className="font-mono tabular-nums text-sm font-bold text-slate-900 mt-0.5 truncate">
                  {formatCompactINR(totalPayable)}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-amber-400/85 overflow-hidden flex">
                <div
                  className="h-full bg-emerald-600 transition-all duration-200"
                  style={{ width: `${principalPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                <span>Principal {principalPct.toFixed(0)}%</span>
                <span>Interest {interestPct.toFixed(0)}%</span>
              </div>
            </div>
          </div>

          {/* Loan Amount Input + Slider + Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="quick-calc-amount" className="text-xs font-semibold text-slate-700">
                Loan Amount (₹)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                {formatINR(principal)}
              </span>
            </div>
            <input
              id="quick-calc-amount"
              type="number"
              min="1000"
              step="10000"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <input
              type="range"
              aria-label="Adjust quick calculator loan amount"
              min={50000}
              max={10000000}
              step={50000}
              value={Math.min(10000000, Math.max(50000, principal))}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {AMOUNT_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmountInput(String(amt))}
                  className={`min-h-[34px] rounded-lg border text-[11px] font-mono font-semibold tabular-nums transition-colors ${
                    principal === amt
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {formatCompactINR(amt)}
                </button>
              ))}
            </div>
          </div>

          {/* Rate & Tenure Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="quick-calc-rate" className="block text-xs font-semibold text-slate-700">
                Interest (% p.a.)
              </label>
              <input
                id="quick-calc-rate"
                type="number"
                min="0"
                max="60"
                step="0.05"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <input
                type="range"
                aria-label="Adjust quick calculator interest rate"
                min={5}
                max={24}
                step={0.1}
                value={Math.min(24, Math.max(5, rate))}
                onChange={(e) => setRateInput(e.target.value)}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="quick-calc-tenure" className="block text-xs font-semibold text-slate-700">
                Tenure (Months)
              </label>
              <input
                id="quick-calc-tenure"
                type="number"
                min="1"
                max="480"
                value={tenureInput}
                onChange={(e) => setTenureInput(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <p className="text-[11px] text-slate-500 tabular-nums">
                {(tenure / 12).toFixed(1)} years
              </p>
            </div>
          </div>

          {/* Quick Tenure Chips */}
          <div className="grid grid-cols-5 gap-1.5">
            {TENURE_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTenureInput(String(m))}
                className={`min-h-[34px] rounded-lg border text-[11px] font-mono font-semibold tabular-nums transition-colors ${
                  tenure === m
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {m >= 12 ? `${m / 12}y` : `${m}m`}
              </button>
            ))}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            {onUseInAddLoan && (
              <button
                type="button"
                onClick={() =>
                  onUseInAddLoan({
                    principalAmount: Math.max(1000, principal),
                    annualInterestRate: Number(rate.toFixed(2)),
                    tenureMonths: tenure,
                  })
                }
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Use in New Loan
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
