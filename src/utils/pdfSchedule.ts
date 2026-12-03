import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AmortizationRow, LoanSummary } from '../types/loan';
import { formatDateDDMMYYYY, getTodayIso } from './formatters';

const pdfInrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

function formatPdfINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(Math.round(safe));
  return `${safe < 0 ? '-' : ''}Rs. ${pdfInrFormatter.format(abs)}`;
}

function sanitizeFilenamePart(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export interface SchedulePdfOptions {
  summary: LoanSummary;
  rows: AmortizationRow[];
  periodLabel: string;
}

export function downloadAmortizationSchedulePdf({
  summary,
  rows,
  periodLabel,
}: SchedulePdfOptions): string {
  const { loan } = summary;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const generatedDate = formatDateDDMMYYYY(getTodayIso());

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('RupeeLedger', marginX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225); // slate-300
  doc.text('Loan Amortization Schedule Summary', marginX, 18.5);

  doc.setFontSize(8.5);
  doc.setTextColor(167, 243, 208); // emerald-200
  doc.text(`Generated: ${generatedDate}`, pageWidth - marginX, 12, { align: 'right' });
  doc.setTextColor(203, 213, 225);
  doc.text(`Period: ${periodLabel}`, pageWidth - marginX, 18.5, { align: 'right' });

  // Loan Title Row
  let cursorY = 36;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`${loan.lenderName} — ${loan.loanType}`, marginX, cursorY);

  cursorY += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(
    `Start Date: ${formatDateDDMMYYYY(loan.startDate)}  |  Est. Payoff: ${summary.payoffDateFormatted ?? '—'}  |  Status: ${summary.isClosed ? 'Paid Off' : `${summary.remainingMonths} EMIs remaining`}`,
    marginX,
    cursorY
  );

  // Loan Overview Summary Box
  cursorY += 4.5;
  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.roundedRect(marginX, cursorY, contentWidth, 26, 2.5, 2.5, 'FD');

  const colW = contentWidth / 4;
  const overviewMetrics = [
    { label: 'Original Principal', value: formatPdfINR(loan.principalAmount) },
    { label: 'Interest Rate', value: `${loan.annualInterestRate.toFixed(2)}% p.a.` },
    { label: 'Monthly EMI', value: formatPdfINR(summary.monthlyEmi) },
    { label: 'EMIs Progress', value: `${loan.paidEmis} / ${loan.tenureMonths} paid` },
    { label: 'Outstanding Principal', value: formatPdfINR(summary.outstandingPrincipal) },
    { label: 'Remaining Interest', value: formatPdfINR(summary.remainingInterest) },
    { label: 'Total Loan Interest', value: formatPdfINR(summary.totalInterest) },
    { label: 'Total Loan Payable', value: formatPdfINR(summary.totalPayable) },
  ];

  overviewMetrics.forEach((metric, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const x = marginX + 4 + col * colW;
    const y = cursorY + 6 + row * 11.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(metric.label, x, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(metric.value, x, y + 4.3);
  });

  // Filtered Period Totals Strip
  cursorY += 31;
  const periodTotalEmi = rows.reduce((sum, r) => sum + r.emi, 0);
  const periodTotalPrincipal = rows.reduce((sum, r) => sum + r.principalPaid, 0);
  const periodTotalInterest = rows.reduce((sum, r) => sum + r.interestPaid, 0);

  doc.setFillColor(236, 253, 245); // emerald-50
  doc.setDrawColor(167, 243, 208); // emerald-200
  doc.roundedRect(marginX, cursorY, contentWidth, 14, 2, 2, 'FD');

  const stripW = contentWidth / 4;
  const stripMetrics = [
    { label: `${periodLabel} (${rows.length}m)`, value: 'Period Totals', color: [6, 95, 70] as const },
    { label: 'Total EMI', value: formatPdfINR(periodTotalEmi), color: [15, 23, 42] as const },
    { label: 'Principal Paid', value: formatPdfINR(periodTotalPrincipal), color: [4, 120, 87] as const },
    { label: 'Interest Paid', value: formatPdfINR(periodTotalInterest), color: [180, 83, 9] as const },
  ];

  stripMetrics.forEach((item, idx) => {
    const x = marginX + 4 + idx * stripW;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(item.label, x, cursorY + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(item.color[0], item.color[1], item.color[2]);
    doc.text(item.value, x, cursorY + 10);
  });

  // Amortization Table
  autoTable(doc, {
    startY: cursorY + 18,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [
      ['#', 'Month', 'Due Date', 'Opening', 'EMI', 'Principal', 'Interest', 'Closing', 'Status'],
    ],
    body: rows.map((row) => [
      String(row.monthIndex),
      row.monthLabel,
      row.dateFormatted,
      formatPdfINR(row.openingBalance),
      formatPdfINR(row.emi),
      formatPdfINR(row.principalPaid),
      formatPdfINR(row.interestPaid),
      formatPdfINR(row.closingBalance),
      row.isPaid ? 'Paid' : 'Upcoming',
    ]),
    foot: [
      [
        '',
        'Period Total',
        `${rows.length} EMIs`,
        '',
        formatPdfINR(periodTotalEmi),
        formatPdfINR(periodTotalPrincipal),
        formatPdfINR(periodTotalInterest),
        '',
        '',
      ],
    ],
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: { top: 2.2, right: 2, bottom: 2.2, left: 2 },
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'left', cellWidth: 18 },
      2: { halign: 'left', cellWidth: 20 },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
      5: { halign: 'right', textColor: [4, 120, 87] },
      6: { halign: 'right', textColor: [180, 83, 9] },
      7: { halign: 'right' },
      8: { halign: 'center', cellWidth: 17 },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const rowData = rows[data.row.index];
        if (rowData?.isPaid) {
          data.cell.styles.fillColor = [240, 253, 244];
          if (data.column.index === 8) {
            data.cell.styles.textColor = [4, 120, 87];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      }
    },
  });

  // Page Footer with Total Page Count
  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `RupeeLedger · ${loan.lenderName} (${loan.loanType})`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Page ${page} of ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const lenderSlug = sanitizeFilenamePart(loan.lenderName) || 'Loan';
  const periodSlug = sanitizeFilenamePart(periodLabel) || 'Schedule';
  const filename = `RupeeLedger_${lenderSlug}_${periodSlug}_Schedule.pdf`;
  doc.save(filename);

  return filename;
}
