import {
  AmortizationRow,
  Loan,
  LoanSummary,
  LoanType,
  PrepaymentGoal,
  PrepaymentMode,
  PrepaymentSimulationResult,
} from '../types/loan';
import {
  diffDaysBetweenIso,
  formatDateDDMMYYYY,
  formatMonthYear,
  getDaysInMonth,
  getIndianFinancialYear,
  getTodayIso,
  parseIsoDate,
  toIsoDate,
} from './formatters';

/**
 * Standard reducing-balance EMI formula:
 * EMI = [P * R * (1 + R)^N] / [(1 + R)^N - 1]
 */
export function calculateReducingBalanceEmi(
  principal: number,
  annualInterestRate: number,
  tenureMonths: number
): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  const monthlyRate = annualInterestRate / 12 / 100;
  if (monthlyRate === 0) {
    return Math.round(principal / tenureMonths);
  }
  const factor = Math.pow(1 + monthlyRate, tenureMonths);
  const emi = (principal * monthlyRate * factor) / (factor - 1);
  return Math.round(emi);
}

function addMonths(year: number, month: number, offset: number): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + offset;
  return {
    year: Math.floor(zeroBased / 12),
    month: (zeroBased % 12) + 1,
  };
}

export function getFirstEmiMonth(startDateIso: string, emiDueDay: number): { year: number; month: number } {
  const { year, month, day } = parseIsoDate(startDateIso);
  if (day <= emiDueDay) {
    return { year, month };
  }
  return addMonths(year, month, 1);
}

export function generateAmortizationSchedule(loan: Loan): AmortizationRow[] {
  const { principalAmount, annualInterestRate, tenureMonths, startDate, emiDueDay, paidEmis } = loan;
  if (principalAmount <= 0 || tenureMonths <= 0) return [];

  const monthlyRate = annualInterestRate / 12 / 100;
  const baseEmi = calculateReducingBalanceEmi(principalAmount, annualInterestRate, tenureMonths);
  const firstMonth = getFirstEmiMonth(startDate, emiDueDay);

  const rows: AmortizationRow[] = [];
  let balance = Math.round(principalAmount);

  for (let i = 0; i < tenureMonths && balance > 0; i++) {
    const { year, month } = addMonths(firstMonth.year, firstMonth.month, i);
    const clampedDay = Math.min(Math.max(1, emiDueDay), getDaysInMonth(year, month));
    const dueDateIso = toIsoDate(year, month, clampedDay);

    const openingBalance = balance;
    const interestPaid = monthlyRate === 0 ? 0 : Math.round(openingBalance * monthlyRate);

    const isFinalScheduledMonth = i === tenureMonths - 1;
    let principalPaid: number;
    let emi: number;

    if (isFinalScheduledMonth || openingBalance + interestPaid <= baseEmi) {
      principalPaid = openingBalance;
      emi = principalPaid + interestPaid;
    } else {
      principalPaid = Math.max(0, Math.min(openingBalance, baseEmi - interestPaid));
      emi = principalPaid + interestPaid;
    }

    const closingBalance = Math.max(0, openingBalance - principalPaid);

    rows.push({
      monthIndex: i + 1,
      dueDateIso,
      dateFormatted: formatDateDDMMYYYY(dueDateIso),
      monthLabel: formatMonthYear(year, month),
      financialYear: getIndianFinancialYear(year, month),
      openingBalance,
      emi,
      principalPaid,
      interestPaid,
      closingBalance,
      isPaid: i < paidEmis,
    });

    balance = closingBalance;
  }

  return rows;
}

export function summarizeLoan(loan: Loan, referenceIso: string = getTodayIso()): LoanSummary {
  const schedule = generateAmortizationSchedule(loan);
  const monthlyEmi = calculateReducingBalanceEmi(
    loan.principalAmount,
    loan.annualInterestRate,
    loan.tenureMonths
  );

  let totalPayable = 0;
  let totalInterest = 0;
  let paidPrincipal = 0;
  let paidInterest = 0;
  let remainingInterest = 0;
  let remainingMonths = 0;

  let nextUnpaidRow: AmortizationRow | null = null;

  for (const row of schedule) {
    totalPayable += row.emi;
    totalInterest += row.interestPaid;
    if (row.isPaid) {
      paidPrincipal += row.principalPaid;
      paidInterest += row.interestPaid;
    } else {
      remainingInterest += row.interestPaid;
      remainingMonths += 1;
      if (!nextUnpaidRow) {
        nextUnpaidRow = row;
      }
    }
  }

  const outstandingPrincipal = nextUnpaidRow ? nextUnpaidRow.openingBalance : 0;
  const totalRemainingPayable = outstandingPrincipal + remainingInterest;
  const nextEmiInterest = nextUnpaidRow ? nextUnpaidRow.interestPaid : 0;
  const nextEmiPrincipal = nextUnpaidRow ? nextUnpaidRow.principalPaid : 0;
  const nextClosingBalance = nextUnpaidRow ? nextUnpaidRow.closingBalance : 0;
  const lastRow = schedule.length > 0 ? schedule[schedule.length - 1] : null;
  const isClosed = remainingMonths === 0 || outstandingPrincipal === 0;

  const nextDueDateIso = nextUnpaidRow ? nextUnpaidRow.dueDateIso : null;
  const nextDueDateFormatted = nextUnpaidRow ? nextUnpaidRow.dateFormatted : null;
  const daysUntilDue = nextDueDateIso ? diffDaysBetweenIso(referenceIso, nextDueDateIso) : null;

  const payoffDateIso = lastRow ? lastRow.dueDateIso : null;
  const payoffDateFormatted = lastRow ? lastRow.dateFormatted : null;

  return {
    loan,
    monthlyEmi,
    schedule,
    totalPayable,
    totalInterest,
    outstandingPrincipal,
    remainingInterest,
    totalRemainingPayable,
    remainingMonths,
    paidPrincipal,
    paidInterest,
    nextEmiInterest,
    nextEmiPrincipal,
    nextClosingBalance,
    nextDueDateIso,
    nextDueDateFormatted,
    daysUntilDue,
    payoffDateIso,
    payoffDateFormatted,
    isClosed,
  };
}

export function simulatePrepayment(
  summary: LoanSummary,
  mode: PrepaymentMode,
  goal: PrepaymentGoal,
  rawAmount: number
): PrepaymentSimulationResult {
  const { loan, monthlyEmi, outstandingPrincipal, remainingInterest, remainingMonths, schedule } = summary;
  const amount = Math.max(0, Math.round(rawAmount));
  const monthlyRate = loan.annualInterestRate / 12 / 100;

  const firstUnpaidIdx = schedule.findIndex((r) => !r.isPaid);
  const startMonthInfo =
    firstUnpaidIdx >= 0
      ? parseIsoDate(schedule[firstUnpaidIdx].dueDateIso)
      : parseIsoDate(getTodayIso());

  const originalPayoffFormatted = summary.payoffDateFormatted ?? formatDateDDMMYYYY(getTodayIso());

  if (outstandingPrincipal <= 0 || remainingMonths <= 0 || amount <= 0) {
    return {
      originalMonths: remainingMonths,
      newMonths: remainingMonths,
      tenureReduced: 0,
      originalRemainingInterest: remainingInterest,
      newRemainingInterest: remainingInterest,
      interestSaved: 0,
      originalEmi: monthlyEmi,
      newEmi: monthlyEmi,
      emiReduced: 0,
      originalPayoffFormatted,
      newPayoffFormatted: originalPayoffFormatted,
      startingPrincipal: outstandingPrincipal,
      lumpSumApplied: 0,
    };
  }

  let balance = outstandingPrincipal;
  let lumpSumApplied = 0;

  if (mode === 'lump_sum') {
    lumpSumApplied = Math.min(balance, amount);
    balance = Math.max(0, balance - lumpSumApplied);
  }

  if (balance === 0) {
    return {
      originalMonths: remainingMonths,
      newMonths: 0,
      tenureReduced: remainingMonths,
      originalRemainingInterest: remainingInterest,
      newRemainingInterest: 0,
      interestSaved: remainingInterest,
      originalEmi: monthlyEmi,
      newEmi: 0,
      emiReduced: monthlyEmi,
      originalPayoffFormatted,
      newPayoffFormatted: formatDateDDMMYYYY(getTodayIso()),
      startingPrincipal: outstandingPrincipal,
      lumpSumApplied,
    };
  }

  let newTotalInterest = 0;
  let newMonths = 0;
  let activeEmi = monthlyEmi;

  if (mode === 'lump_sum' && goal === 'reduce_emi') {
    // Keep remaining tenure constant, recast monthly EMI lower
    activeEmi = calculateReducingBalanceEmi(balance, loan.annualInterestRate, remainingMonths);
    let simBalance = balance;
    for (let m = 0; m < remainingMonths && simBalance > 0; m++) {
      const interest = monthlyRate === 0 ? 0 : Math.round(simBalance * monthlyRate);
      const isLast = m === remainingMonths - 1;
      const principal =
        isLast || simBalance + interest <= activeEmi
          ? simBalance
          : Math.max(0, Math.min(simBalance, activeEmi - interest));
      newTotalInterest += interest;
      simBalance = Math.max(0, simBalance - principal);
      newMonths += 1;
    }
  } else if (mode === 'extra_monthly' && goal === 'reduce_emi') {
    // Keep tenure fixed, apply extra monthly contribution & recast base EMI annually (every 12 months)
    let simBalance = balance;
    let currentBaseEmi = monthlyEmi;
    let totalRecastBaseEmi = 0;

    for (let m = 0; m < remainingMonths && simBalance > 0; m++) {
      if (m > 0 && m % 12 === 0) {
        const monthsLeft = remainingMonths - m;
        currentBaseEmi = calculateReducingBalanceEmi(simBalance, loan.annualInterestRate, monthsLeft);
      }
      totalRecastBaseEmi += currentBaseEmi;
      const interest = monthlyRate === 0 ? 0 : Math.round(simBalance * monthlyRate);
      const totalPayment = currentBaseEmi + amount;
      const isLast = m === remainingMonths - 1;
      const principal =
        isLast || simBalance + interest <= totalPayment
          ? simBalance
          : Math.max(0, Math.min(simBalance, totalPayment - interest));
      newTotalInterest += interest;
      simBalance = Math.max(0, simBalance - principal);
      newMonths += 1;
    }
    activeEmi = newMonths > 0 ? Math.round(totalRecastBaseEmi / newMonths) : monthlyEmi;
  } else {
    // Reduce Tenure (Keep EMI same; for extra_monthly, pay monthlyEmi + extra each month)
    const monthlyPayment = mode === 'extra_monthly' ? monthlyEmi + amount : monthlyEmi;
    let simBalance = balance;
    const safetyCap = remainingMonths + 12;

    while (simBalance > 0 && newMonths < safetyCap) {
      const interest = monthlyRate === 0 ? 0 : Math.round(simBalance * monthlyRate);
      const principal =
        simBalance + interest <= monthlyPayment
          ? simBalance
          : Math.max(1, Math.min(simBalance, monthlyPayment - interest));
      newTotalInterest += interest;
      simBalance = Math.max(0, simBalance - principal);
      newMonths += 1;
    }
  }

  const endMonthInfo = addMonths(startMonthInfo.year, startMonthInfo.month, Math.max(0, newMonths - 1));
  const clampedDay = Math.min(loan.emiDueDay, getDaysInMonth(endMonthInfo.year, endMonthInfo.month));
  const newPayoffFormatted = formatDateDDMMYYYY(
    toIsoDate(endMonthInfo.year, endMonthInfo.month, clampedDay)
  );

  const interestSaved = Math.max(0, remainingInterest - newTotalInterest);
  const tenureReduced = Math.max(0, remainingMonths - newMonths);
  const emiReduced = goal === 'reduce_emi' ? Math.max(0, monthlyEmi - activeEmi) : 0;

  return {
    originalMonths: remainingMonths,
    newMonths,
    tenureReduced,
    originalRemainingInterest: remainingInterest,
    newRemainingInterest: newTotalInterest,
    interestSaved,
    originalEmi: monthlyEmi,
    newEmi: activeEmi,
    emiReduced,
    originalPayoffFormatted,
    newPayoffFormatted,
    startingPrincipal: outstandingPrincipal,
    lumpSumApplied,
  };
}

interface LoanTypeKeywordRule {
  loanType: LoanType;
  patterns: RegExp[];
}

// Explicit product/category keywords take priority over general bank-brand defaults.
const EXPLICIT_LOAN_TYPE_RULES: LoanTypeKeywordRule[] = [
  {
    loanType: 'Credit Card EMI',
    patterns: [
      /\bcredit\s*card\b/i,
      /\bcard\s*emi\b/i,
      /\bamex\b/i,
      /\bamerican\s*express\b/i,
      /\b(sbi|hdfc|icici|axis|kotak)\s*card\b/i,
      /\bonecard\b/i,
      /\bsimpl\b/i,
      /\blazypay\b/i,
      /\bslice\b/i,
      /\buni\s*card\b/i,
      /\brupay\b/i,
      /\bvisa\b/i,
      /\bmastercard\b/i,
      /\bscapia\b/i,
      /\bkiwi\b/i,
    ],
  },
  {
    loanType: 'Education Loan',
    patterns: [
      /\beducation\b/i,
      /\bstudent\b/i,
      /\bstudy\b/i,
      /\bvidya\s*lakshmi\b/i,
      /\bcredila\b/i,
      /\bavanse\b/i,
      /\bincred\b/i,
      /\bauxilo\b/i,
      /\bprodigy\b/i,
      /\bmpower\b/i,
      /\btuition\b/i,
      /\bcollege\b/i,
      /\buniversity\b/i,
    ],
  },
  {
    loanType: 'Vehicle Loan',
    patterns: [
      /\bcar\b/i,
      /\bauto\b/i,
      /\bvehicle\b/i,
      /\bbike\b/i,
      /\btwo[\s-]*wheeler\b/i,
      /\b2[\s-]*wheeler\b/i,
      /\bscooter\b/i,
      /\bev\s*loan\b/i,
      /\bmaruti\b/i,
      /\bhyundai\b/i,
      /\btata\s*motors\b/i,
      /\btvs\s*credit\b/i,
      /\bhero\s*fincorp\b/i,
      /\bsuzuki\b/i,
      /\bhonda\b/i,
      /\bkia\b/i,
      /\btoyota\b/i,
      /\bsundaram\b/i,
    ],
  },
  {
    loanType: 'Home Loan',
    patterns: [
      /\bhome\b/i,
      /\bhousing\b/i,
      /\bmortgage\b/i,
      /\bproperty\b/i,
      /\bflat\b/i,
      /\bapartment\b/i,
      /\bgriha\b/i,
      /\blichfl\b/i,
      /\blic\s*hfl\b/i,
      /\bpnb\s*housing\b/i,
      /\baadhar\s*housing\b/i,
      /\baptus\b/i,
      /\bcan\s*fin\b/i,
      /\bindiabulls\b/i,
      /\bbajaj\s*housing\b/i,
      /\bpiramal\s*housing\b/i,
      /\bgruh\b/i,
    ],
  },
  {
    loanType: 'Personal Loan',
    patterns: [
      /\bpersonal\b/i,
      /\bconsumer\b/i,
      /\binstant\s*loan\b/i,
      /\bbajaj\s*(finserv|finance)\b/i,
      /\bnavi\b/i,
      /\bkreditbee\b/i,
      /\bmoneytap\b/i,
      /\bcashe\b/i,
      /\bfibe\b/i,
      /\bearlysalary\b/i,
      /\bstashfin\b/i,
      /\bzestmoney\b/i,
      /\bpaytm\b/i,
      /\bphonepe\b/i,
      /\bjupiter\b/i,
      /\bfi\s*money\b/i,
      /\btata\s*capital\b/i,
      /\baditya\s*birla\b/i,
      /\bfullerton\b/i,
      /\bsmfg\b/i,
      /\bl\s*&\s*t\s*finance\b/i,
      /\bchola\b/i,
      /\bshriram\b/i,
      /\bmuthoot\b/i,
      /\bmanappuram\b/i,
    ],
  },
];

const LENDER_BRAND_DEFAULTS: LoanTypeKeywordRule[] = [
  {
    loanType: 'Home Loan',
    patterns: [
      /\bhdfc\b/i,
      /\blic\b/i,
      /\bpnb\b/i,
      /\bcanara\b/i,
      /\bbank\s*of\s*baroda\b/i,
      /\bbob\b/i,
      /\bunion\s*bank\b/i,
      /\bindian\s*bank\b/i,
      /\bfederal\b/i,
    ],
  },
  {
    loanType: 'Vehicle Loan',
    patterns: [
      /\bsbi\b/i,
      /\bstate\s*bank\b/i,
      /\bicici\b/i,
      /\bkotak\b/i,
      /\bindusind\b/i,
      /\byes\s*bank\b/i,
      /\bidfc\b/i,
      /\bmahindra\b/i,
    ],
  },
  {
    loanType: 'Personal Loan',
    patterns: [
      /\baxis\b/i,
      /\bbajaj\b/i,
      /\brbl\b/i,
      /\bhsbc\b/i,
      /\bciti(bank)?\b/i,
      /\bstandard\s*chartered\b/i,
      /\bbandhan\b/i,
    ],
  },
];

/**
 * Auto-detects the most likely LoanType from lender name keywords
 * (e.g., 'HDFC' -> 'Home Loan', 'SBI' -> 'Vehicle Loan'), prioritizing explicit
 * product keywords over general lender defaults. Returns null if no match.
 */
export function detectLoanTypeFromLender(lenderName: string): LoanType | null {
  const normalized = lenderName.trim();
  if (!normalized) return null;

  for (const rule of EXPLICIT_LOAN_TYPE_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(normalized))) {
      return rule.loanType;
    }
  }

  for (const rule of LENDER_BRAND_DEFAULTS) {
    if (rule.patterns.some((pattern) => pattern.test(normalized))) {
      return rule.loanType;
    }
  }

  return null;
}

