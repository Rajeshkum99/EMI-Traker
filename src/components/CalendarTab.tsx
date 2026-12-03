import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
} from 'lucide-react';
import { AmortizationRow, LoanSummary } from '../types/loan';
import {
  diffDaysBetweenIso,
  formatCompactINR,
  formatDateDDMMYYYY,
  formatINR,
  formatMonthYear,
  getDaysInMonth,
  getTodayIso,
  parseIsoDate,
  toIsoDate,
} from '../utils/formatters';

interface CalendarTabProps {
  summaries: LoanSummary[];
  onMarkPaid: (loanId: string) => void;
  onOpenAddLoan: () => void;
}

interface CalendarEmiEvent {
  loanId: string;
  lenderName: string;
  loanType: string;
  tenureMonths: number;
  isNextUnpaid: boolean;
  row: AmortizationRow;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function addYearMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const zero = year * 12 + (month - 1) + delta;
  return {
    year: Math.floor(zero / 12),
    month: (zero % 12) + 1,
  };
}

export function CalendarTab({
  summaries,
  onMarkPaid,
  onOpenAddLoan,
}: CalendarTabProps) {
  const todayIso = getTodayIso();
  const todayParts = parseIsoDate(todayIso);

  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [cursor, setCursor] = useState<{ year: number; month: number }>({
    year: todayParts.year,
    month: todayParts.month,
  });
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);
  const [listHorizonMonths, setListHorizonMonths] = useState<number>(6);

  // Build map of ISO date -> scheduled EMI events across all loans
  const { eventsByDate, eventsByMonth, allEventsChrono } = useMemo(() => {
    const byDate = new Map<string, CalendarEmiEvent[]>();
    const byMonth = new Map<string, CalendarEmiEvent[]>();
    const all: CalendarEmiEvent[] = [];

    for (const summary of summaries) {
      const nextUnpaidIdx = summary.schedule.findIndex((r) => !r.isPaid);
      for (let i = 0; i < summary.schedule.length; i++) {
        const row = summary.schedule[i];
        const event: CalendarEmiEvent = {
          loanId: summary.loan.id,
          lenderName: summary.loan.lenderName,
          loanType: summary.loan.loanType,
          tenureMonths: summary.loan.tenureMonths,
          isNextUnpaid: i === nextUnpaidIdx,
          row,
        };
        all.push(event);

        const listDate = byDate.get(row.dueDateIso) ?? [];
        listDate.push(event);
        byDate.set(row.dueDateIso, listDate);

        const monthKey = row.dueDateIso.slice(0, 7); // YYYY-MM
        const listMonth = byMonth.get(monthKey) ?? [];
        listMonth.push(event);
        byMonth.set(monthKey, listMonth);
      }
    }

    all.sort((a, b) => a.row.dueDateIso.localeCompare(b.row.dueDateIso));
    for (const list of byDate.values()) {
      list.sort((a, b) => b.row.emi - a.row.emi);
    }
    for (const list of byMonth.values()) {
      list.sort((a, b) => a.row.dueDateIso.localeCompare(b.row.dueDateIso));
    }

    return { eventsByDate: byDate, eventsByMonth: byMonth, allEventsChrono: all };
  }, [summaries]);

  if (summaries.length === 0) {
    return (
      <div className="px-4 py-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
            <CalendarDays className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900">
              No EMI dates scheduled
            </h2>
            <p className="text-xs text-slate-600">
              Add a loan to visualize monthly EMI due dates across the calendar.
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

  const currentMonthKey = `${cursor.year}-${String(cursor.month).padStart(2, '0')}`;
  const monthEvents = eventsByMonth.get(currentMonthKey) ?? [];
  const monthTotalEmi = monthEvents.reduce((sum, e) => sum + e.row.emi, 0);
  const monthTotalInterest = monthEvents.reduce((sum, e) => sum + e.row.interestPaid, 0);
  const monthTotalPrincipal = monthEvents.reduce((sum, e) => sum + e.row.principalPaid, 0);

  // Upcoming 6-month quick chips starting from current real month
  const upcomingMonthPills = Array.from({ length: 6 }, (_, offset) => {
    const ym = addYearMonth(todayParts.year, todayParts.month, offset);
    const key = `${ym.year}-${String(ym.month).padStart(2, '0')}`;
    const evts = eventsByMonth.get(key) ?? [];
    return {
      ...ym,
      key,
      label: formatMonthYear(ym.year, ym.month),
      count: evts.length,
    };
  });

  // Build calendar grid cells for cursor month
  const daysInMonth = getDaysInMonth(cursor.year, cursor.month);
  const firstDayOfWeek = new Date(cursor.year, cursor.month - 1, 1).getDay(); // 0..6
  const leadingEmptyCells = Array.from({ length: firstDayOfWeek }, (_, i) => i);
  const dayNumbers = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const handleSelectMonth = (year: number, month: number) => {
    setCursor({ year, month });
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    const evts = eventsByMonth.get(monthKey) ?? [];
    if (year === todayParts.year && month === todayParts.month) {
      setSelectedDayIso(todayIso);
    } else if (evts.length > 0) {
      setSelectedDayIso(evts[0].row.dueDateIso);
    } else {
      setSelectedDayIso(toIsoDate(year, month, 1));
    }
  };

  // Determine events for selected day (or fallback to month list context)
  const selectedDayEvents = eventsByDate.get(selectedDayIso) ?? [];
  const selectedDayInCursorMonth = selectedDayIso.startsWith(currentMonthKey);

  // List view grouped months (starting from today's month through horizon)
  const listMonthsGroups = useMemo(() => {
    const endYm = addYearMonth(todayParts.year, todayParts.month, listHorizonMonths - 1);
    const startKey = `${todayParts.year}-${String(todayParts.month).padStart(2, '0')}-01`;
    const endKey = `${endYm.year}-${String(endYm.month).padStart(2, '0')}-31`;

    const filtered = allEventsChrono.filter(
      (e) => e.row.dueDateIso >= startKey && e.row.dueDateIso <= endKey
    );

    const groups: { monthKey: string; label: string; totalEmi: number; items: CalendarEmiEvent[] }[] = [];
    const map = new Map<string, CalendarEmiEvent[]>();

    for (const evt of filtered) {
      const mKey = evt.row.dueDateIso.slice(0, 7);
      const arr = map.get(mKey) ?? [];
      arr.push(evt);
      map.set(mKey, arr);
    }

    for (const [mKey, items] of map.entries()) {
      const [y, m] = mKey.split('-').map(Number);
      groups.push({
        monthKey: mKey,
        label: formatMonthYear(y, m),
        totalEmi: items.reduce((s, x) => s + x.row.emi, 0),
        items,
      });
    }

    return groups;
  }, [allEventsChrono, listHorizonMonths, todayParts.month, todayParts.year]);

  const renderEventRow = (evt: CalendarEmiEvent) => {
    const daysDelta = diffDaysBetweenIso(todayIso, evt.row.dueDateIso);
    const isUrgent = !evt.row.isPaid && daysDelta <= 7;

    return (
      <div
        key={`${evt.loanId}-${evt.row.monthIndex}`}
        className="p-3.5 flex items-center justify-between gap-3"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-sm font-semibold text-slate-900 truncate">
              {evt.lenderName}
            </span>
            <span className="text-xs text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-slate-600 truncate">{evt.loanType}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="font-mono tabular-nums font-bold text-slate-900">
              {formatINR(evt.row.emi)}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-amber-700 font-medium">
              Int {formatINR(evt.row.interestPaid)}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-emerald-700 font-medium">
              Prin {formatINR(evt.row.principalPaid)}
            </span>
          </div>

          <p className="text-[11px] tabular-nums text-slate-500">
            {evt.row.dateFormatted} · EMI #{evt.row.monthIndex}/{evt.tenureMonths} ·{' '}
            {evt.row.isPaid ? (
              <span className="text-emerald-700 font-semibold">Paid</span>
            ) : daysDelta < 0 ? (
              <span className="text-rose-600 font-semibold">Overdue {Math.abs(daysDelta)}d</span>
            ) : daysDelta === 0 ? (
              <span className="text-rose-600 font-semibold">Due today</span>
            ) : isUrgent ? (
              <span className="text-amber-700 font-semibold">Due in {daysDelta}d</span>
            ) : (
              <span>Scheduled</span>
            )}
          </p>
        </div>

        {evt.row.isPaid ? (
          <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1 shrink-0">
            <Check className="w-3.5 h-3.5" />
            Paid
          </span>
        ) : evt.isNextUnpaid ? (
          <button
            type="button"
            onClick={() => onMarkPaid(evt.loanId)}
            className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-semibold flex items-center gap-1 shrink-0 transition-all"
          >
            <Check className="w-3.5 h-3.5" />
            Mark Paid
          </button>
        ) : (
          <span className="text-[11px] font-medium text-slate-400 shrink-0">Upcoming</span>
        )}
      </div>
    );
  };

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Top View Mode Switch & Month Summary */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Repayment Schedule
            </h2>
            <p className="text-xs text-slate-500">Current &amp; upcoming EMI due dates</p>
          </div>

          <div
            role="tablist"
            aria-label="Schedule display mode"
            className="inline-flex p-1 bg-slate-100 rounded-xl shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'calendar'}
              onClick={() => setViewMode('calendar')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Calendar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
          </div>
        </div>

        {viewMode === 'calendar' ? (
          <>
            {/* Quick Upcoming Month Selector Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {upcomingMonthPills.map((m) => {
                const isSelected = m.key === currentMonthKey;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => handleSelectMonth(m.year, m.month)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* Month Totals Strip */}
            <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
              <div>
                <p className="text-[11px] text-slate-500">
                  {monthEvents.length} {monthEvents.length === 1 ? 'EMI' : 'EMIs'} Due
                </p>
                <p className="font-mono tabular-nums text-xs font-bold text-slate-900 mt-0.5">
                  {formatINR(monthTotalEmi)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Principal</p>
                <p className="font-mono tabular-nums text-xs font-bold text-emerald-700 mt-0.5">
                  {formatINR(monthTotalPrincipal)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Interest</p>
                <p className="font-mono tabular-nums text-xs font-bold text-amber-700 mt-0.5">
                  {formatINR(monthTotalInterest)}
                </p>
              </div>
            </div>
          </>
        ) : (
          /* List Horizon Filter */
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-medium text-slate-600">Show schedule for</span>
            <div className="inline-flex gap-1 p-1 bg-slate-100 rounded-lg">
              {[3, 6, 12].map((months) => (
                <button
                  key={months}
                  type="button"
                  onClick={() => setListHorizonMonths(months)}
                  className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    listHorizonMonths === months
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {months} mos
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {viewMode === 'calendar' ? (
        <>
          {/* Interactive Monthly Calendar Grid */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  const prev = addYearMonth(cursor.year, cursor.month, -1);
                  handleSelectMonth(prev.year, prev.month);
                }}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="text-center">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {formatMonthYear(cursor.year, cursor.month)}
                </h3>
                {(cursor.year !== todayParts.year || cursor.month !== todayParts.month) && (
                  <button
                    type="button"
                    onClick={() => handleSelectMonth(todayParts.year, todayParts.month)}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  >
                    Jump to today
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-label="Next month"
                onClick={() => {
                  const next = addYearMonth(cursor.year, cursor.month, 1);
                  handleSelectMonth(next.year, next.month);
                }}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Header Row */}
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-1">
                  {day}
                </div>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-1">
              {leadingEmptyCells.map((idx) => (
                <div key={`empty-${idx}`} className="h-12" />
              ))}

              {dayNumbers.map((dayNum) => {
                const iso = toIsoDate(cursor.year, cursor.month, dayNum);
                const dayEvents = eventsByDate.get(iso) ?? [];
                const hasEvents = dayEvents.length > 0;
                const allPaid = hasEvents && dayEvents.every((e) => e.row.isPaid);
                const hasUrgent =
                  hasEvents &&
                  dayEvents.some(
                    (e) => !e.row.isPaid && diffDaysBetweenIso(todayIso, iso) <= 7
                  );

                const isToday = iso === todayIso;
                const isSelected = iso === selectedDayIso;

                let cellStyle =
                  'bg-white border-transparent text-slate-800 hover:bg-slate-50';
                if (isSelected) {
                  cellStyle = 'bg-slate-900 border-slate-900 text-white';
                } else if (hasEvents && allPaid) {
                  cellStyle = 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100';
                } else if (hasEvents && hasUrgent) {
                  cellStyle = 'bg-rose-50 border-rose-200 text-rose-900 hover:bg-rose-100';
                } else if (hasEvents) {
                  cellStyle = 'bg-amber-50 border-amber-200 text-amber-950 hover:bg-amber-100';
                } else if (isToday) {
                  cellStyle = 'bg-slate-100 border-slate-300 text-slate-900';
                }

                const dayTotal = dayEvents.reduce((s, e) => s + e.row.emi, 0);

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDayIso(iso)}
                    aria-label={`${formatDateDDMMYYYY(iso)}${
                      hasEvents ? `, ${dayEvents.length} EMI due (${formatINR(dayTotal)})` : ''
                    }`}
                    aria-pressed={isSelected}
                    className={`h-12 rounded-xl border flex flex-col items-center justify-center gap-0.5 px-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${cellStyle}`}
                  >
                    <span
                      className={`text-xs tabular-nums leading-none ${
                        isToday || hasEvents ? 'font-bold' : 'font-medium'
                      }`}
                    >
                      {dayNum}
                    </span>

                    {hasEvents ? (
                      <span
                        className={`text-[9px] font-mono tabular-nums leading-none truncate max-w-full ${
                          isSelected
                            ? 'text-emerald-300'
                            : allPaid
                              ? 'text-emerald-700'
                              : hasUrgent
                                ? 'text-rose-700'
                                : 'text-amber-800'
                        }`}
                      >
                        {formatCompactINR(dayTotal).replace(' ', '')}
                      </span>
                    ) : isToday ? (
                      <span
                        className={`text-[8px] font-semibold leading-none ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        Today
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Compact Color Legend */}
            <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-300" />
                Paid
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-100 border border-rose-300" />
                Due soon / Overdue
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-100 border border-amber-300" />
                Scheduled EMI
              </span>
            </div>
          </div>

          {/* Selected Date or Month EMI Breakdown */}
          {selectedDayInCursorMonth && selectedDayEvents.length > 0 ? (
            <section aria-label="Selected day EMIs" className="space-y-2">
              <h3 className="font-display text-xs font-bold text-slate-600 px-0.5 tabular-nums">
                EMIs on {formatDateDDMMYYYY(selectedDayIso)}
              </h3>
              <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                {selectedDayEvents.map(renderEventRow)}
              </div>
            </section>
          ) : (
            <section aria-label="Selected month EMIs" className="space-y-2">
              <h3 className="font-display text-xs font-bold text-slate-600 px-0.5">
                {selectedDayInCursorMonth && selectedDayEvents.length === 0
                  ? `No EMI on ${formatDateDDMMYYYY(selectedDayIso)} · All ${formatMonthYear(
                      cursor.year,
                      cursor.month
                    )} Due Dates`
                  : `Due Dates in ${formatMonthYear(cursor.year, cursor.month)}`}
              </h3>
              {monthEvents.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-4 text-center text-xs text-slate-500">
                  No EMIs scheduled in {formatMonthYear(cursor.year, cursor.month)}.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                  {monthEvents.map(renderEventRow)}
                </div>
              )}
            </section>
          )}
        </>
      ) : (
        /* Chronological List View */
        <div className="space-y-4">
          {listMonthsGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
              No EMIs scheduled in the next {listHorizonMonths} months.
            </div>
          ) : (
            listMonthsGroups.map((group) => (
              <section key={group.monthKey} className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="font-display text-xs font-bold text-slate-700">{group.label}</h3>
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-600">
                    Total {formatINR(group.totalEmi)}
                  </span>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                  {group.items.map(renderEventRow)}
                </div>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
}
