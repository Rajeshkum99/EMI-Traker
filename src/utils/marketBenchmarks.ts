import { LoanSummary, LoanType } from '../types/loan';

export interface MarketBenchmark {
  loanType: LoanType;
  lowRate: number;
  avgRate: number;
  highRate: number;
  label: string;
}

/**
 * Grounded Indian retail lending benchmark ranges (SBI, HDFC, ICICI, 2025–2026).
 */
export const INDIA_MARKET_BENCHMARKS: Record<LoanType, MarketBenchmark> = {
  'Home Loan': {
    loanType: 'Home Loan',
    lowRate: 7.45,
    avgRate: 8.0,
    highRate: 8.8,
    label: '7.45%–8.80%',
  },
  'Vehicle Loan': {
    loanType: 'Vehicle Loan',
    lowRate: 8.4,
    avgRate: 9.1,
    highRate: 9.85,
    label: '8.40%–9.85%',
  },
  'Personal Loan': {
    loanType: 'Personal Loan',
    lowRate: 10.25,
    avgRate: 12.5,
    highRate: 16.5,
    label: '10.25%–16.50%',
  },
  'Education Loan': {
    loanType: 'Education Loan',
    lowRate: 8.15,
    avgRate: 9.5,
    highRate: 11.5,
    label: '8.15%–11.50%',
  },
  'Credit Card EMI': {
    loanType: 'Credit Card EMI',
    lowRate: 13.0,
    avgRate: 15.0,
    highRate: 18.0,
    label: '13.00%–18.00%',
  },
};

export type HeatTier = 'low' | 'moderate' | 'elevated' | 'high' | 'critical';

export interface LoanInterestIntensity {
  summary: LoanSummary;
  benchmark: MarketBenchmark;
  interestToPrincipalPct: number; // remainingInterest / outstandingPrincipal * 100
  monthlyEmiInterestSharePct: number; // nextEmiInterest / monthlyEmi * 100
  rateSpreadVsMarket: number; // loan rate - benchmark avgRate
  intensityScore: number; // 0 - 100 composite heat score
  heatTier: HeatTier;
  heatLabel: string;
}

export function getHeatTierFromValue(normalized0to100: number): HeatTier {
  if (normalized0to100 >= 75) return 'critical';
  if (normalized0to100 >= 55) return 'high';
  if (normalized0to100 >= 35) return 'elevated';
  if (normalized0to100 >= 18) return 'moderate';
  return 'low';
}

export function getHeatLabel(tier: HeatTier): string {
  switch (tier) {
    case 'critical':
      return 'Very High';
    case 'high':
      return 'High';
    case 'elevated':
      return 'Elevated';
    case 'moderate':
      return 'Moderate';
    default:
      return 'Low';
  }
}

export function computeLoanInterestIntensity(summary: LoanSummary): LoanInterestIntensity {
  const { loan, outstandingPrincipal, remainingInterest, monthlyEmi, nextEmiInterest } = summary;
  const benchmark = INDIA_MARKET_BENCHMARKS[loan.loanType];

  const interestToPrincipalPct =
    outstandingPrincipal > 0 ? (remainingInterest / outstandingPrincipal) * 100 : 0;

  const monthlyEmiInterestSharePct =
    monthlyEmi > 0 ? (nextEmiInterest / monthlyEmi) * 100 : 0;

  const rateSpreadVsMarket = Number((loan.annualInterestRate - benchmark.avgRate).toFixed(2));

  // Normalize sub-signals onto 0-100 scale
  const ratioSignal = Math.min(100, (interestToPrincipalPct / 100) * 100);
  const emiBurnSignal = Math.min(100, monthlyEmiInterestSharePct);
  const spreadSignal = Math.max(0, Math.min(100, 40 + rateSpreadVsMarket * 25));

  const intensityScore = Math.round(
    ratioSignal * 0.4 + emiBurnSignal * 0.35 + spreadSignal * 0.25
  );

  const heatTier = getHeatTierFromValue(intensityScore);

  return {
    summary,
    benchmark,
    interestToPrincipalPct,
    monthlyEmiInterestSharePct,
    rateSpreadVsMarket,
    intensityScore,
    heatTier,
    heatLabel: getHeatLabel(heatTier),
  };
}
