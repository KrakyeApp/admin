'use client';

import { FileText, Receipt, Search, Wallet, X, Download } from 'lucide-react';
import { jsPDF } from 'jspdf';
import NextImage from 'next/image';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { DatePicker } from '@/components/date-picker';
import { StyledSelect } from '@/components/styled-select';
import { useAdmin } from '@/lib/admin-context';
import {
  ApiClientError,
  getInvoiceDetail,
  getStudentFeeSummary,
  recordStudentPayment,
  type AcademicYear,
  type FeeItem,
  type Invoice,
  type PaymentMethod,
  type StudentFeeSummary,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';
import { LoadingCap } from '@/components/loading-states';
import { schoolContactLines } from '@/lib/school-contact';
import type { SchoolContact } from '@/lib/api-client';

/** A payment receipt to show or download, with whose it is. */
export type ReceiptTarget = {
  receiptNumber: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  paidAt: string;
  studentName: string;
  studentNumber: string;
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile Money',
  bank_transfer: 'Bank Transfer',
  card: 'Card',
  other: 'Other',
};

export function formatMoney(amount: number, currency = 'GHS'): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const COMPACT_UNITS = [
  { value: 1e12, suffix: 'T' },
  { value: 1e9, suffix: 'B' },
  { value: 1e6, suffix: 'M' },
  { value: 1e3, suffix: 'K' },
] as const;

/**
 * A short figure for tight spaces, at most four significant digits:
 *   950.50   36.18K   125.4K   1.235M   45.68M   3.4B
 * Under 1,000 it stays exact. Four digits keep related figures adding up
 * (36,180 billed − 75 paid shows as 36.18K and 36.11K), and never grow past six characters.
 */
export function formatCompactAmount(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs < 1000) {
    return sign + abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  for (let i = 0; i < COMPACT_UNITS.length; i++) {
    const unit = COMPACT_UNITS[i];
    if (abs < unit.value) continue;
    const scaled = abs / unit.value;
    const digits = scaled < 10 ? 3 : scaled < 100 ? 2 : 1;
    const rounded = Number(scaled.toFixed(digits));
    // 999,960 rounds to 1000.0K; show it as 1M instead.
    if (rounded >= 1000 && i > 0) return `${sign}1${COMPACT_UNITS[i - 1].suffix}`;
    return `${sign}${rounded.toLocaleString('en-US', { maximumFractionDigits: digits })}${unit.suffix}`;
  }
  return sign + abs.toLocaleString('en-US');
}

/** formatCompactAmount with the currency: GHS 36.18K. Pair with formatMoney in a title. */
export function formatMoneyCompact(amount: number, currency = 'GHS'): string {
  return `${currency} ${formatCompactAmount(amount)}`;
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export type PrintableBill = {
  currency: string;
  items: FeeItem[];
  totalAmount: number;
  discount: number;
  amountPaid: number;
  currentBalance: number;
  previousBalance: number;
  otherYearBalance: number;
  arrearsByYear: Array<{ name: string; amount: number }>;
};

export type CurrentBillPreviewTarget = {
  bill: PrintableBill;
  academicYearName: string;
  studentName: string;
  studentNumber: string;
};

export const PDF_COLORS = {
  primary: [124, 58, 237] as [number, number, number],
  deep: [94, 23, 235] as [number, number, number],
  ink: [31, 41, 55] as [number, number, number],
  muted: [107, 114, 128] as [number, number, number],
  line: [226, 232, 240] as [number, number, number],
  soft: [245, 243, 250] as [number, number, number],
  success: [5, 150, 105] as [number, number, number],
};

export function loadCrestDataUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('Could not prepare the school crest for the PDF.'));
          return;
        }
        context.drawImage(image, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        reject(new Error('Could not embed the school crest in the PDF.'));
      }
    };
    image.onerror = () => reject(new Error('Could not load the school crest for the PDF.'));
    image.src = url;
  });
}

export function addPdfHeader(
  pdf: jsPDF,
  schoolName: string,
  crestDataUrl: string | null,
  title: string,
  contact?: SchoolContact,
) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  pdf.setFillColor(...PDF_COLORS.primary);
  pdf.rect(0, 0, pageWidth, 4, 'F');
  if (crestDataUrl) {
    pdf.addImage(crestDataUrl, 'PNG', 16, 13, 22, 22);
  } else {
    pdf.setFillColor(...PDF_COLORS.soft);
    pdf.roundedRect(16, 13, 22, 22, 2, 2, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.setTextColor(...PDF_COLORS.primary);
    pdf.text(schoolName.trim().charAt(0).toUpperCase() || 'S', 27, 27, { align: 'center' });
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.setTextColor(...PDF_COLORS.ink);
  const nameLines = pdf.splitTextToSize(schoolName, 88) as string[];
  pdf.text(nameLines, 45, 20);
  // Under the name: the address, then phone and email, as far as fits above the rule.
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...PDF_COLORS.muted);
  let contactY = 20 + nameLines.length * 5.2;
  for (const line of schoolContactLines(contact).flatMap((text) => pdf.splitTextToSize(text, 100) as string[])) {
    if (contactY > 39.5) break;
    pdf.text(line, 45, contactY);
    contactY += 4;
  }
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(...PDF_COLORS.primary);
  pdf.text(title, pageWidth - 16, 20, { align: 'right' });
  pdf.setDrawColor(...PDF_COLORS.line);
  pdf.line(16, 42, pageWidth - 16, 42);
}

export function addPdfSectionTitle(pdf: jsPDF, title: string, y: number): number {
  const pageWidth = pdf.internal.pageSize.getWidth();
  if (y + 10 > 276) {
    pdf.addPage();
    y = 18;
  }
  pdf.setFillColor(...PDF_COLORS.soft);
  pdf.roundedRect(16, y, pageWidth - 32, 9, 1, 1, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(...PDF_COLORS.primary);
  pdf.text(title, 20, y + 6);
  return y + 14;
}

export function addPdfTableHeader(
  pdf: jsPDF,
  y: number,
  amountLabel: string,
  descriptionLabel = 'Description',
): number {
  const pageWidth = pdf.internal.pageSize.getWidth();
  pdf.setFillColor(243, 244, 246);
  pdf.rect(16, y, pageWidth - 32, 10, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.ink);
  pdf.text('#', 20, y + 6.5);
  pdf.text(descriptionLabel, 38, y + 6.5);
  pdf.text(amountLabel, pageWidth - 20, y + 6.5, { align: 'right' });
  return y + 10;
}

export function addPdfTableRow(
  pdf: jsPDF,
  index: number,
  description: string,
  amount: string,
  y: number,
  amountLabel: string,
): number {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const descriptionLines = pdf.splitTextToSize(description, pageWidth - 91);
  const rowHeight = Math.max(10, descriptionLines.length * 4.5 + 5);
  if (y + rowHeight > 276) {
    pdf.addPage();
    y = addPdfTableHeader(pdf, 18, amountLabel);
  }
  pdf.setDrawColor(...PDF_COLORS.line);
  pdf.line(16, y + rowHeight, pageWidth - 16, y + rowHeight);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(...PDF_COLORS.ink);
  pdf.text(String(index).padStart(2, '0'), 20, y + 6);
  pdf.text(descriptionLines, 38, y + 6);
  pdf.text(amount, pageWidth - 20, y + 6, { align: 'right' });
  return y + rowHeight;
}

export function addPdfTotalRow(
  pdf: jsPDF,
  label: string,
  amount: string,
  y: number,
  emphasize = false,
): number {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const labelLines = pdf.splitTextToSize(label, 58);
  const rowHeight = Math.max(9, labelLines.length * 4.5 + 3);
  if (y + rowHeight > 276) {
    pdf.addPage();
    y = 20;
  }
  pdf.setFont('helvetica', emphasize ? 'bold' : 'normal');
  pdf.setFontSize(emphasize ? 10 : 9);
  pdf.setTextColor(...(emphasize ? PDF_COLORS.primary : PDF_COLORS.ink));
  pdf.text(labelLines, pageWidth - 76, y + 5, { align: 'right' });
  pdf.text(amount, pageWidth - 20, y + 6, { align: 'right' });
  if (emphasize) {
    pdf.setDrawColor(...PDF_COLORS.line);
    pdf.line(pageWidth - 80, y, pageWidth - 16, y);
  }
  return y + rowHeight;
}

export function addPdfDetailRow(pdf: jsPDF, label: string, value: string, y: number): number {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const valueLines = pdf.splitTextToSize(value, pageWidth - 86);
  const rowHeight = Math.max(10, valueLines.length * 4.5 + 3);
  if (y + rowHeight > 276) {
    pdf.addPage();
    y = 20;
  }
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text(label, 20, y + 5);
  pdf.setTextColor(...PDF_COLORS.ink);
  pdf.text(valueLines, 68, y + 5);
  pdf.setDrawColor(...PDF_COLORS.line);
  pdf.line(16, y + rowHeight, pageWidth - 16, y + rowHeight);
  return y + rowHeight;
}

/**
 * A readable PDF name, e.g. "Kofi Mensah - Receipt RCP-0012.pdf": who it is for, what it is and its
 * number, so a folder of downloads sorts by student and each file says what it holds.
 */
export function pdfFileName(...parts: Array<string | undefined>): string {
  const name = parts
    .map((part) => (part ?? '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' - ');
  return `${name || 'Document'}.pdf`;
}


export async function downloadStudentBillPdf({
  schoolName,
  crestUrl,
  schoolContact,
  studentName,
  studentNumber,
  academicYearName,
  bill,
}: {
  schoolName: string;
  crestUrl?: string;
  /** The school's address, phone and email, printed under its name. */
  schoolContact?: SchoolContact;
  studentName: string;
  studentNumber: string;
  academicYearName: string;
  bill: PrintableBill;
}) {
  const crestDataUrl = crestUrl ? await loadCrestDataUrl(crestUrl) : null;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  addPdfHeader(pdf, schoolName, crestDataUrl, 'Student Bill', schoolContact);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(...PDF_COLORS.ink);
  pdf.text(studentName, 16, 54);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text(`Student ID: ${studentNumber || '—'}`, 16, 60);
  pdf.text(`Academic Year: ${academicYearName}`, 16, 66);
  pdf.text(`Generated: ${new Date().toLocaleDateString('en-GB')}`, pageWidth - 16, 60, {
    align: 'right',
  });

  const totalOwed = bill.currentBalance + bill.previousBalance + bill.otherYearBalance;
  pdf.setFillColor(...PDF_COLORS.soft);
  pdf.roundedRect(16, 74, pageWidth - 32, 18, 2, 2, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text('Total Amount Due', 21, 81);
  pdf.setFontSize(13);
  pdf.setTextColor(...PDF_COLORS.primary);
  pdf.text(formatMoney(totalOwed, bill.currency), 21, 88);
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text(`Status: ${totalOwed > 0 ? 'Outstanding' : 'Paid'}`, pageWidth - 21, 84, {
    align: 'right',
  });
  if (totalOwed <= 0) {
    pdf.setTextColor(...PDF_COLORS.success);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Paid', pageWidth - 21, 89, { align: 'right' });
  }

  let y = addPdfSectionTitle(pdf, 'Current Academic Year Charges', 101);
  y = addPdfTableHeader(pdf, y, `Amount (${bill.currency})`);
  if (bill.items.length === 0) {
    y = addPdfTableRow(pdf, 1, 'No fees billed for this academic year.', '—', y, `Amount (${bill.currency})`);
  } else {
    bill.items.forEach((item, index) => {
      y = addPdfTableRow(
        pdf,
        index + 1,
        item.label,
        formatMoney(item.amount, bill.currency),
        y,
        `Amount (${bill.currency})`,
      );
    });
  }
  y += 3;
  y = addPdfTotalRow(pdf, 'Sub Total', formatMoney(bill.totalAmount, bill.currency), y);
  if (bill.discount > 0) {
    y = addPdfTotalRow(pdf, 'Waivers / Discounts', `-${formatMoney(bill.discount, bill.currency)}`, y);
  }
  y = addPdfTotalRow(pdf, 'Paid Toward Current Year', formatMoney(bill.amountPaid, bill.currency), y);
  y = addPdfTotalRow(pdf, 'Current-Year Balance', formatMoney(bill.currentBalance, bill.currency), y);

  y += 4;
  if (bill.arrearsByYear.length > 0 || bill.otherYearBalance > 0) {
    y = addPdfSectionTitle(pdf, 'Previous-Year Arrears', y);
    bill.arrearsByYear.forEach((arrears) => {
      y = addPdfTotalRow(pdf, arrears.name, formatMoney(arrears.amount, bill.currency), y);
    });
    if (bill.otherYearBalance > 0) {
      y = addPdfTotalRow(
        pdf,
        'Other Academic Year Balance',
        formatMoney(bill.otherYearBalance, bill.currency),
        y,
      );
    }
  }
  y += 2;
  addPdfTotalRow(pdf, 'Total Amount Due', formatMoney(totalOwed, bill.currency), y, true);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text(
    'Payments are recorded on the student account and are not assigned to individual bills.',
    16,
    Math.min(pdf.internal.pageSize.getHeight() - 12, 282),
  );
  pdf.save(pdfFileName(studentName, 'Fee Bill', academicYearName));
}

export async function downloadInvoiceBillPdf({
  schoolName,
  crestUrl,
  schoolContact,
  studentName,
  studentNumber,
  academicYearName,
  termName,
  invoice,
}: {
  schoolName: string;
  crestUrl?: string;
  /** The school's address, phone and email, printed under its name. */
  schoolContact?: SchoolContact;
  studentName: string;
  studentNumber: string;
  academicYearName: string;
  termName?: string;
  invoice: Invoice;
}) {
  const crestDataUrl = crestUrl ? await loadCrestDataUrl(crestUrl) : null;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const totalAmount = Math.max(0, invoice.totalAmount - invoice.discount);
  addPdfHeader(pdf, schoolName, crestDataUrl, 'Student Bill', schoolContact);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(...PDF_COLORS.ink);
  pdf.text(studentName, 16, 54);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text(`Student ID: ${studentNumber || '—'}`, 16, 60);
  pdf.text(`Academic Year: ${academicYearName}${termName ? ` · ${termName}` : ''}`, 16, 66);
  if (invoice.dueDate) {
    pdf.text(`Due Date: ${formatDate(invoice.dueDate)}`, pageWidth - 16, 66, { align: 'right' });
  }

  const summaryTop = 76;
  const summaryWidth = (pageWidth - 32) / 4;
  const summaryItems: Array<[string, string, boolean]> = [
    ['Bill Number', invoice.invoiceNumber, false],
    ['Issued Date', formatDate(invoice.issuedAt), false],
    ['Bill Status', invoice.status === 'cancelled' ? 'Cancelled' : 'Issued', false],
    ['Total Amount', formatMoney(totalAmount, invoice.currency), false],
  ];
  pdf.setDrawColor(...PDF_COLORS.line);
  pdf.line(16, summaryTop, pageWidth - 16, summaryTop);
  pdf.line(16, summaryTop + 22, pageWidth - 16, summaryTop + 22);
  summaryItems.forEach(([label, value], index) => {
    const x = 16 + index * summaryWidth + 4;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    pdf.setTextColor(...PDF_COLORS.muted);
    pdf.text(label, x, summaryTop + 7);
    pdf.setFontSize(8);
    pdf.setTextColor(...PDF_COLORS.ink);
    pdf.text(pdf.splitTextToSize(value, summaryWidth - 8), x, summaryTop + 15);
  });

  let y = addPdfTableHeader(pdf, summaryTop + 30, `Amount (${invoice.currency})`, 'Fee Item');
  if (invoice.items.length === 0) {
    y = addPdfTableRow(pdf, 1, 'No fee items on this bill.', '—', y, `Amount (${invoice.currency})`);
  } else {
    invoice.items.forEach((item, index) => {
      y = addPdfTableRow(
        pdf,
        index + 1,
        item.label,
        formatMoney(item.amount, invoice.currency),
        y,
        `Amount (${invoice.currency})`,
      );
    });
  }
  y += 3;
  y = addPdfTotalRow(pdf, 'Sub Total', formatMoney(invoice.totalAmount, invoice.currency), y);
  if (invoice.discount > 0) {
    const discountLabel = invoice.discountReason
      ? `Waiver / Discount (${invoice.discountReason})`
      : 'Waiver / Discount';
    y = addPdfTotalRow(
      pdf,
      discountLabel,
      `-${formatMoney(invoice.discount, invoice.currency)}`,
      y,
    );
  }
  y = addPdfTotalRow(pdf, 'Total Amount', formatMoney(totalAmount, invoice.currency), y, true);
  y = addPdfTotalRow(
    pdf,
    'Bill Balance Before Account Payments',
    formatMoney(invoice.balance, invoice.currency),
    y,
  );
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text(
    'Payments are recorded on the student account and are not assigned to individual bills.',
    16,
    Math.min(y + 8, 282),
  );
  pdf.save(pdfFileName(studentName, `Bill ${invoice.invoiceNumber}`));
}

export async function downloadPaymentReceiptPdf({
  schoolName,
  crestUrl,
  schoolContact,
  studentName,
  studentNumber,
  payment,
}: {
  schoolName: string;
  crestUrl?: string;
  /** The school's address, phone and email, printed under its name. */
  schoolContact?: SchoolContact;
  studentName: string;
  studentNumber: string;
  payment: {
    receiptNumber: string;
    amount: number;
    currency: string;
    method: PaymentMethod;
    reference?: string;
    notes?: string;
    paidAt: string;
  };
}) {
  const crestDataUrl = crestUrl ? await loadCrestDataUrl(crestUrl) : null;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  addPdfHeader(pdf, schoolName, crestDataUrl, 'Payment Receipt', schoolContact);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(...PDF_COLORS.ink);
  pdf.text(studentName, 16, 54);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text(`Student ID: ${studentNumber || '—'}`, 16, 60);

  const summaryTop = 72;
  const summaryWidth = (pageWidth - 32) / 4;
  const summaryItems: Array<[string, string, boolean]> = [
    ['Order Number', payment.receiptNumber, false],
    ['Transaction Date', formatDateTime(payment.paidAt), false],
    ['Payment Status', 'Success', true],
    ['Total Amount', formatMoney(payment.amount, payment.currency), false],
  ];
  pdf.setDrawColor(...PDF_COLORS.line);
  pdf.line(16, summaryTop, pageWidth - 16, summaryTop);
  pdf.line(16, summaryTop + 22, pageWidth - 16, summaryTop + 22);
  summaryItems.forEach(([label, value, isSuccess], index) => {
    const x = 16 + index * summaryWidth + 4;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    pdf.setTextColor(...PDF_COLORS.muted);
    pdf.text(label, x, summaryTop + 7);
    pdf.setFontSize(8);
    pdf.setTextColor(...(isSuccess ? PDF_COLORS.success : PDF_COLORS.ink));
    pdf.text(pdf.splitTextToSize(value, summaryWidth - 8), x, summaryTop + 15);
  });

  let y = addPdfTableHeader(pdf, summaryTop + 30, `Amount (${payment.currency})`, 'Fee Category');
  y = addPdfTableRow(
    pdf,
    1,
    payment.notes || 'Student account payment',
    formatMoney(payment.amount, payment.currency),
    y,
    `Amount (${payment.currency})`,
  );
  y += 3;
  y = addPdfTotalRow(pdf, 'Sub Total', formatMoney(payment.amount, payment.currency), y);
  y = addPdfTotalRow(pdf, 'Total Amount', formatMoney(payment.amount, payment.currency), y, true);

  y += 8;
  y = addPdfSectionTitle(pdf, 'Payment Details', y);
  y = addPdfDetailRow(pdf, 'Payment Method', PAYMENT_METHOD_LABELS[payment.method], y);
  if (payment.reference) y = addPdfDetailRow(pdf, 'Reference', payment.reference, y);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...PDF_COLORS.muted);
  pdf.text('This payment has been recorded on the student account.', 16, Math.min(y + 8, 282));
  pdf.save(pdfFileName(studentName, `Receipt ${payment.receiptNumber}`));
}

export function getStudentName(studentRef: Invoice['studentId']): {
  name: string;
  number: string;
} {
  if (typeof studentRef === 'string') {
    return { name: studentRef, number: '' };
  }
  return {
    name: `${studentRef.firstName} ${studentRef.lastName}`,
    number: studentRef.studentNumber,
  };
}


// ─── Student account ──────────────────────────────────────────────────────────

export interface FeeAccountStudent {
  _id: string;
  firstName: string;
  lastName: string;
  studentNumber: string;
}

/**
 * One student's fee account, as the Fees page shows it: the current bill (with arrears) and the
 * payment history, with bills, receipts and payments. Used on the Fees page, the student's
 * Financials tab and the parent's Financials tab, so all three look and work the same.
 */
export function StudentFeeAccount({
  student,
  className,
  years,
  terms,
  refreshKey = 0,
  onChanged,
}: {
  student: FeeAccountStudent;
  /** Shown after the student number, e.g. the current class. */
  className?: string;
  years: AcademicYear[];
  terms: Term[];
  /** Bump to reload the account (after a change made elsewhere on the page). */
  refreshKey?: number;
  /** After a payment is recorded here. */
  onChanged?: () => void;
}) {
  const { bootstrap } = useAdmin();
  const [studentFeeSummary, setStudentFeeSummary] = useState<StudentFeeSummary | null>(null);
  const [studentSummaryLoading, setStudentSummaryLoading] = useState(true);
  const [studentSummaryError, setStudentSummaryError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [studentDetailsTab, setStudentDetailsTab] = useState<'bill' | 'history'>('bill');
  const [historySearch, setHistorySearch] = useState('');
  const [historyPageSize, setHistoryPageSize] = useState(10);
  const [historyPage, setHistoryPage] = useState(1);
  const [currentBillPreviewTarget, setCurrentBillPreviewTarget] =
    useState<CurrentBillPreviewTarget | null>(null);
  const [studentPaymentTarget, setStudentPaymentTarget] = useState<{
    studentId: string;
    studentName: string;
    balances: Array<{ currency: string; amount: number }>;
  } | null>(null);
  const [detailTarget, setDetailTarget] = useState<Invoice | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<ReceiptTarget | null>(null);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(null);
  const showSuccess = (text: string) => toast.success(text);
  const showError = (err: unknown) =>
    toast.error(
      err instanceof ApiClientError || err instanceof Error ? err.message : 'Something went wrong.',
    );

  useEffect(() => {
    let active = true;
    const token = getAccessToken();
    void Promise.resolve().then(async () => {
      setStudentSummaryLoading(true);
      setStudentSummaryError(null);
      if (!token) {
        if (active) {
          setStudentSummaryError('Sign in again to load this student account.');
          setStudentSummaryLoading(false);
        }
        return;
      }
      try {
        const result = await getStudentFeeSummary(token, student._id);
        if (active) setStudentFeeSummary(result);
      } catch (err) {
        if (active) {
          setStudentSummaryError(err instanceof Error ? err.message : 'Could not load this student account.');
        }
      } finally {
        if (active) setStudentSummaryLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [student._id, reloadKey, refreshKey]);

  const currentAcademicYear = useMemo(
    () =>
      years.find((year) => year.isCurrent) ??
      [...years].sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ??
      null,
    [years],
  );

  const studentBillByCurrency = useMemo(() => {
    const balances = new Map<
      string,
      {
        currency: string;
        items: Map<string, number>;
        totalAmount: number;
        discount: number;
        amountPaid: number;
        currentBalance: number;
        previousBalance: number;
        otherYearBalance: number;
        arrearsByYear: Map<string, { name: string; amount: number; startDate: string }>;
      }
    >();
    const getBalance = (currency: string) => {
      let balance = balances.get(currency);
      if (!balance) {
        balance = {
          currency,
          items: new Map(),
          totalAmount: 0,
          discount: 0,
          amountPaid: 0,
          currentBalance: 0,
          previousBalance: 0,
          otherYearBalance: 0,
          arrearsByYear: new Map(),
        };
        balances.set(currency, balance);
      }
      return balance;
    };

    for (const invoice of studentFeeSummary?.invoices ?? []) {
      const currentYearInvoice =
        !currentAcademicYear || invoice.academicYearId === currentAcademicYear._id;
      const balance = getBalance(invoice.currency);

      if (currentYearInvoice) {
        balance.totalAmount += invoice.totalAmount;
        balance.discount += invoice.discount;
        for (const item of invoice.items) {
          balance.items.set(item.label, (balance.items.get(item.label) ?? 0) + item.amount);
        }
      }
    }

    for (const yearBalance of studentFeeSummary?.balancesByYear ?? []) {
      if (yearBalance.balance <= 0) continue;
      const invoiceYear = years.find((year) => year._id === yearBalance.academicYearId);
      const currentYearBalance =
        !currentAcademicYear || yearBalance.academicYearId === currentAcademicYear._id;
      const isPreviousYear =
        currentAcademicYear !== null &&
        !currentYearBalance &&
        (!invoiceYear || invoiceYear.startDate < currentAcademicYear.startDate);
      const balance = getBalance(yearBalance.currency);

      if (currentYearBalance) {
        balance.currentBalance += yearBalance.balance;
      } else if (isPreviousYear) {
        balance.previousBalance += yearBalance.balance;
        const arrears = balance.arrearsByYear.get(yearBalance.academicYearId) ?? {
          name: invoiceYear?.name ?? 'Previous academic year',
          amount: 0,
          startDate: invoiceYear?.startDate ?? '',
        };
        arrears.amount += yearBalance.balance;
        balance.arrearsByYear.set(yearBalance.academicYearId, arrears);
      } else {
        balance.otherYearBalance += yearBalance.balance;
      }
    }

    for (const balance of balances.values()) {
      balance.amountPaid = Math.max(0, balance.totalAmount - balance.discount - balance.currentBalance);
    }

    return Array.from(balances.values())
      .filter((balance) => balance.totalAmount > 0 || balance.previousBalance > 0 || balance.otherYearBalance > 0)
      .map((balance) => ({
        ...balance,
        items: Array.from(balance.items, ([label, amount]) => ({ label, amount })),
        arrearsByYear: Array.from(balance.arrearsByYear.values()).sort((a, b) =>
          b.startDate.localeCompare(a.startDate),
        ),
      }));
  }, [currentAcademicYear, studentFeeSummary, years]);

  const outstandingByCurrency = useMemo(
    () =>
      studentBillByCurrency
        .map((bill) => ({
          currency: bill.currency,
          amount: bill.currentBalance + bill.previousBalance + bill.otherYearBalance,
        }))
        .filter((balance) => balance.amount > 0),
    [studentBillByCurrency],
  );

  function handleOpenCurrentBillPreview(bill: PrintableBill) {
    if (!student) {
      showError(new Error('Select a student before viewing their bill.'));
      return;
    }
    setCurrentBillPreviewTarget({
      bill,
      academicYearName: currentAcademicYear?.name ?? 'All Academic Years',
      studentName: `${student.firstName} ${student.lastName}`,
      studentNumber: student.studentNumber,
    });
  }

  async function handleDownloadBillPdf(target: CurrentBillPreviewTarget) {
    const documentId = `bill-${target.bill.currency}`;
    setDownloadingDocumentId(documentId);
    try {
      await downloadStudentBillPdf({
        schoolName: bootstrap?.school.name ?? 'School',
        crestUrl: bootstrap?.school.crestUrl,
        schoolContact: bootstrap?.school.contact,
        studentName: target.studentName,
        studentNumber: target.studentNumber,
        academicYearName: target.academicYearName,
        bill: target.bill,
      });
    } catch (error) {
      showError(error);
    } finally {
      setDownloadingDocumentId(null);
    }
  }

  async function handleDownloadReceiptPdf() {
    if (!receiptTarget) {
      showError(new Error('Select a payment receipt before downloading.'));
      return;
    }
    setDownloadingDocumentId('receipt');
    try {
      await downloadPaymentReceiptPdf({
        schoolName: bootstrap?.school.name ?? 'School',
        crestUrl: bootstrap?.school.crestUrl,
        schoolContact: bootstrap?.school.contact,
        studentName: receiptTarget.studentName,
        studentNumber: receiptTarget.studentNumber,
        payment: receiptTarget,
      });
    } catch (error) {
      showError(error);
    } finally {
      setDownloadingDocumentId(null);
    }
  }

  async function handleDownloadInvoicePdf(invoice: Invoice) {
    const { name, number } = getStudentName(invoice.studentId);
    setDownloadingDocumentId(`invoice-bill-${invoice._id}`);
    try {
      await downloadInvoiceBillPdf({
        schoolName: bootstrap?.school.name ?? 'School',
        crestUrl: bootstrap?.school.crestUrl,
        schoolContact: bootstrap?.school.contact,
        studentName: name,
        studentNumber: number,
        academicYearName:
          years.find((year) => year._id === invoice.academicYearId)?.name ?? 'Academic Year',
        termName: terms.find((term) => term._id === invoice.termId)?.name,
        invoice,
      });
    } catch (error) {
      showError(error);
    } finally {
      setDownloadingDocumentId(null);
    }
  }

  const studentPaymentHistory = useMemo(() => {
    const paymentsByReceipt = new Map<
      string,
      {
        receiptNumber: string;
        amount: number;
        currency: string;
        method: PaymentMethod;
        reference?: string;
        notes?: string;
        paidAt: string;
      }
    >();
    for (const payment of studentFeeSummary?.payments ?? []) {
      const current = paymentsByReceipt.get(payment.receiptNumber) ?? {
        receiptNumber: payment.receiptNumber,
        amount: 0,
        currency: payment.currency,
        method: payment.method,
        reference: payment.reference,
        notes: payment.notes,
        paidAt: payment.paidAt,
      };
      current.amount += payment.amount;
      paymentsByReceipt.set(payment.receiptNumber, current);
    }
    return Array.from(paymentsByReceipt.values());
  }, [studentFeeSummary]);

  const studentHistory = useMemo(
    () =>
      [
        ...(studentFeeSummary?.invoices ?? []).map((invoice) => ({
          type: 'bill' as const,
          date: invoice.issuedAt,
          invoice,
        })),
        ...studentPaymentHistory.map((payment) => ({
          type: 'payment' as const,
          date: payment.paidAt,
          payment,
        })),
      ].sort((a, b) => b.date.localeCompare(a.date)),
    [studentFeeSummary, studentPaymentHistory],
  );

  const filteredStudentHistory = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    if (!query) return studentHistory;
    return studentHistory.filter((entry) => {
      const searchableValues =
        entry.type === 'bill'
          ? [
              'bill',
              entry.invoice.invoiceNumber,
              entry.invoice.status,
              ...entry.invoice.items.map((item) => item.label),
              formatMoney(entry.invoice.totalAmount, entry.invoice.currency),
              formatDate(entry.invoice.issuedAt),
            ]
          : [
              'payment',
              entry.payment.receiptNumber,
              entry.payment.notes ?? '',
              PAYMENT_METHOD_LABELS[entry.payment.method],
              entry.payment.reference ?? '',
              formatMoney(entry.payment.amount, entry.payment.currency),
              formatDate(entry.payment.paidAt),
            ];
      return searchableValues.join(' ').toLowerCase().includes(query);
    });
  }, [historySearch, studentHistory]);

  const historyPageCount = Math.max(1, Math.ceil(filteredStudentHistory.length / historyPageSize));
  const currentHistoryPage = Math.min(historyPage, historyPageCount);
  const visibleStudentHistory = filteredStudentHistory.slice(
    (currentHistoryPage - 1) * historyPageSize,
    currentHistoryPage * historyPageSize,
  );

  async function handleOpenDetail(inv: Invoice) {
    const token = getAccessToken();
    if (!token) return;
    try {
      const res = await getInvoiceDetail(token, inv._id);
      setDetailTarget(res.invoice);
    } catch (err) {
      showError(err);
    }
  }

  return (
    <>
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-gray-900">
            {student.firstName} {student.lastName}
          </h3>
          <p className="text-xs text-gray-500">
            {student.studentNumber}
                {className ? ` · ${className}` : ''}
          </p>
        </div>
        {outstandingByCurrency.length > 0 && (
          <button
            type="button"
            onClick={() =>
              setStudentPaymentTarget({
                studentId: student._id,
                studentName: `${student.firstName} ${student.lastName}`,
                balances: outstandingByCurrency,
              })
            }
            className="inline-flex items-center gap-2 rounded-full bg-purple-700 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-purple-800"
          >
            <Wallet className="h-4 w-4" />
            Record Payment
          </button>
        )}
      </div>

      <div className="flex gap-1 rounded-xl bg-gray-100 p-1 sm:w-fit">
        <button
          type="button"
          onClick={() => setStudentDetailsTab('bill')}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            studentDetailsTab === 'bill' ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-500'
          }`}
        >
          Current Bill
        </button>
        <button
          type="button"
          onClick={() => setStudentDetailsTab('history')}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            studentDetailsTab === 'history' ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-500'
          }`}
        >
          Payment History
        </button>
      </div>

      {studentSummaryLoading ? (
        <div className="flex min-h-48 items-center justify-center">
          <LoadingCap className="py-0" />
        </div>
      ) : studentSummaryError ? (
        <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-center">
          <p className="text-sm font-semibold text-red-700">{studentSummaryError}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-200"
          >
            Retry
          </button>
        </div>
      ) : studentDetailsTab === 'bill' ? (
        <div className="space-y-5">
          {studentBillByCurrency.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 p-10 text-center">
              <FileText className="mx-auto mb-3 h-8 w-8 text-gray-300" />
              <p className="text-sm font-semibold text-gray-700">No fees or arrears recorded</p>
            </div>
          ) : (
            studentBillByCurrency.map((bill) => {
              const amountOwed =
                bill.currentBalance + bill.previousBalance + bill.otherYearBalance;
              return (
                <div key={bill.currency} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-100 bg-purple-50/80 px-5 py-4">
                    <div>
                      <h4 className="text-sm font-bold text-gray-800">
                        Fee Schedule for {currentAcademicYear?.name ?? 'All Academic Years'}
                      </h4>
                      <p className="mt-1 text-xs text-gray-600">
                        Includes current-year charges and arrears carried forward from previous years.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenCurrentBillPreview(bill)}
                      className="inline-flex items-center gap-2 rounded-full bg-purple-700 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-purple-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <FileText className="h-4 w-4" />
                      View Bill
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm">
                      <thead className="bg-gray-100 text-xs font-semibold text-gray-700">
                        <tr>
                          <th className="border border-gray-200 px-3 py-2.5 text-left">Fee Item</th>
                          <th className="border border-gray-200 px-3 py-2.5 text-right">
                            Amount ({bill.currency})
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {bill.items.length === 0 ? (
                          <tr>
                            <td colSpan={2} className="border border-gray-200 px-3 py-3 text-center text-xs text-gray-500">
                              No fees billed for this academic year.
                            </td>
                          </tr>
                        ) : (
                          bill.items.map((item) => (
                            <tr key={item.label} className="odd:bg-gray-50/70">
                              <td className="border border-gray-200 px-3 py-2.5">{item.label}</td>
                              <td className="border border-gray-200 px-3 py-2.5 text-right tabular-nums">
                                {formatMoney(item.amount, bill.currency)}
                              </td>
                            </tr>
                          ))
                        )}
                        {bill.discount > 0 && (
                          <tr>
                            <td className="border border-gray-200 px-3 py-2.5">Waivers / Discounts</td>
                            <td className="border border-gray-200 px-3 py-2.5 text-right tabular-nums">
                              -{formatMoney(bill.discount, bill.currency)}
                            </td>
                          </tr>
                        )}
                      </tbody>
                      <tfoot className="bg-gray-50 font-bold">
                        <tr>
                          <td className="border border-gray-200 px-3 py-2.5">Total Amount</td>
                          <td className="border border-gray-200 px-3 py-2.5 text-right tabular-nums">
                            {formatMoney(bill.totalAmount, bill.currency)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  <table className="w-full border-collapse text-sm">
                    <tbody>
                      <tr>
                        <td className="border border-gray-200 px-3 py-2.5">Amount Paid</td>
                        <td className="border border-gray-200 px-3 py-2.5 text-right tabular-nums">
                          {formatMoney(bill.amountPaid, bill.currency)}
                        </td>
                      </tr>
                      <tr className="bg-gray-50/70">
                        <td className="border border-gray-200 px-3 py-2.5">
                          <span className="font-medium">Previous Balance (Arrears)</span>
                          {bill.arrearsByYear.length > 0 && (
                            <div className="mt-1 space-y-0.5 text-xs text-gray-500">
                              {bill.arrearsByYear.map((arrears) => (
                                <p key={arrears.name}>
                                  {arrears.name}: {formatMoney(arrears.amount, bill.currency)}
                                </p>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="border border-gray-200 px-3 py-2.5 text-right align-top tabular-nums">
                          {formatMoney(bill.previousBalance, bill.currency)}
                        </td>
                      </tr>
                      {bill.otherYearBalance > 0 && (
                        <tr>
                          <td className="border border-gray-200 px-3 py-2.5">
                            Other Academic Year Balance
                          </td>
                          <td className="border border-gray-200 px-3 py-2.5 text-right tabular-nums">
                            {formatMoney(bill.otherYearBalance, bill.currency)}
                          </td>
                        </tr>
                      )}
                      <tr className="bg-purple-50 font-bold text-purple-800">
                        <td className="border border-purple-100 px-3 py-2.5">Amount Owed</td>
                        <td className="border border-purple-100 px-3 py-2.5 text-right tabular-nums">
                          {formatMoney(amountOwed, bill.currency)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              );
            })
          )}

        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-4 py-4">
            <h3 className="text-sm font-semibold text-gray-800">Payment History</h3>
            <label className="flex items-center gap-2 text-xs text-gray-600">
              Show
              <StyledSelect
                value={historyPageSize}
                onChange={(event) => {
                  setHistoryPageSize(Number(event.target.value));
                  setHistoryPage(1);
                }}
                className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
                aria-label="Rows per page"
              >
                {[10].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </StyledSelect>
              entries
            </label>
            <label className="ml-auto flex items-center gap-2 text-xs text-gray-600">
              Search:
              <span className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input
                  value={historySearch}
                  onChange={(event) => {
                    setHistorySearch(event.target.value);
                    setHistoryPage(1);
                  }}
                  className="w-44 rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs"
                  aria-label="Search payment history"
                />
              </span>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-left text-xs">
              <thead className="bg-gray-50 text-gray-700">
                <tr>
                  <th className="border border-gray-200 px-3 py-3 font-semibold">No.</th>
                  <th className="border border-gray-200 px-3 py-3 font-semibold">Transaction Date</th>
                  <th className="border border-gray-200 px-3 py-3 font-semibold">Description / Bill</th>
                  <th className="border border-gray-200 px-3 py-3 font-semibold">Amount</th>
                  <th className="border border-gray-200 px-3 py-3 font-semibold">Payment Method</th>
                  <th className="border border-gray-200 px-3 py-3 font-semibold">Status</th>
                  <th className="border border-gray-200 px-3 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleStudentHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="border border-gray-200 px-4 py-10 text-center text-gray-500">
                      {studentHistory.length === 0
                        ? 'No bills or payments recorded yet.'
                        : 'No history entries match your search.'}
                    </td>
                  </tr>
                ) : (
                  visibleStudentHistory.map((entry, index) => {
                    const isBill = entry.type === 'bill';
                    const timestamp = new Date(isBill ? entry.invoice.issuedAt : entry.payment.paidAt);
                    return (
                      <tr
                        key={isBill ? `bill-${entry.invoice._id}` : `payment-${entry.payment.receiptNumber}`}
                        className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50/70'}
                      >
                        <td className="border border-gray-200 px-3 py-3 text-gray-700">
                          {(currentHistoryPage - 1) * historyPageSize + index + 1}
                        </td>
                        <td className="whitespace-nowrap border border-gray-200 px-3 py-3 text-gray-700">
                          {timestamp.toLocaleString('en-GB', {
                            day: 'numeric',
                            month: 'numeric',
                            year: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="border border-gray-200 px-3 py-3 text-gray-700">
                          <div className="flex items-start gap-2">
                            <span className="mt-0.5 rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
                              {isBill ? 'Bill' : 'Payment'}
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium">
                                {isBill
                                  ? entry.invoice.items.map((item) => item.label).join(', ')
                                  : entry.payment.notes || 'No description provided'}
                              </p>
                              <p className="mt-0.5 text-[10px] text-gray-500">
                                {isBill ? entry.invoice.invoiceNumber : entry.payment.receiptNumber}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap border border-gray-200 px-3 py-3 font-medium tabular-nums text-gray-800">
                          {isBill
                            ? formatMoney(entry.invoice.totalAmount, entry.invoice.currency)
                            : formatMoney(entry.payment.amount, entry.payment.currency)}
                        </td>
                        <td className="border border-gray-200 px-3 py-3 text-gray-700">
                          {isBill ? '—' : PAYMENT_METHOD_LABELS[entry.payment.method]}
                        </td>
                        <td className="border border-gray-200 px-3 py-3">
                          <span className={`rounded px-2 py-1 text-[10px] font-semibold ${
                            isBill
                              ? 'bg-purple-50 text-purple-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}>
                            {isBill ? 'Issued' : 'Success'}
                          </span>
                        </td>
                        <td className="border border-gray-200 px-3 py-3">
                          {isBill ? (
                            <button
                              type="button"
                              onClick={() => void handleOpenDetail(entry.invoice)}
                              className="whitespace-nowrap rounded-full bg-purple-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-purple-800"
                            >
                              View Bill
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setReceiptTarget({
                                  ...entry.payment,
                                  studentName: student
                                    ? `${student.firstName} ${student.lastName}`
                                    : 'Student',
                                  studentNumber: student?.studentNumber ?? '',
                                })
                              }
                              className="whitespace-nowrap rounded-full bg-purple-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-purple-800"
                            >
                              <Receipt className="mr-1 inline h-3 w-3" />
                              View Receipt
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-gray-600">
            <span>
              Showing {filteredStudentHistory.length === 0 ? 0 : (currentHistoryPage - 1) * historyPageSize + 1}
              {' '}to {Math.min(currentHistoryPage * historyPageSize, filteredStudentHistory.length)}
              {' '}of {filteredStudentHistory.length} entries
            </span>
            <div className="flex items-center">
              <button
                type="button"
                disabled={currentHistoryPage <= 1}
                onClick={() => setHistoryPage(currentHistoryPage - 1)}
                className="rounded-l-md border border-gray-200 px-3 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
              >
                Previous
              </button>
              <span className="border-y border-gray-200 bg-purple-700 px-3 py-2 font-semibold text-white">
                {currentHistoryPage}
              </span>
              <button
                type="button"
                disabled={currentHistoryPage >= historyPageCount}
                onClick={() => setHistoryPage(currentHistoryPage + 1)}
                className="rounded-r-md border border-gray-200 px-3 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>

      {studentPaymentTarget && (
        <RecordStudentPaymentModal
          student={studentPaymentTarget}
          onClose={() => setStudentPaymentTarget(null)}
          onSaved={async () => {
            setStudentPaymentTarget(null);
            showSuccess('Payment recorded.');
            setReloadKey((key) => key + 1);
            onChanged?.();
          }}
          onError={showError}
        />
      )}

      {currentBillPreviewTarget && (
        <StudentAccountBillPreview
          target={currentBillPreviewTarget}
          schoolName={bootstrap?.school.name ?? 'School'}
          crestUrl={bootstrap?.school.crestUrl}
          onDownload={() => void handleDownloadBillPdf(currentBillPreviewTarget)}
          isDownloading={downloadingDocumentId === `bill-${currentBillPreviewTarget.bill.currency}`}
          onClose={() => setCurrentBillPreviewTarget(null)}
        />
      )}

      {detailTarget && (
        <InvoiceDetailModal
          invoice={detailTarget}
          schoolName={bootstrap?.school.name ?? 'School'}
          crestUrl={bootstrap?.school.crestUrl}
          academicYearName={
            years.find((year) => year._id === detailTarget.academicYearId)?.name ?? 'Academic Year'
          }
          termName={terms.find((term) => term._id === detailTarget.termId)?.name}
          onDownload={() => void handleDownloadInvoicePdf(detailTarget)}
          isDownloading={downloadingDocumentId === `invoice-bill-${detailTarget._id}`}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {receiptTarget && (
        <StudentPaymentReceiptModal
          payment={receiptTarget}
          schoolName={bootstrap?.school.name ?? 'School'}
          crestUrl={bootstrap?.school.crestUrl}
          studentName={receiptTarget.studentName}
          studentNumber={receiptTarget.studentNumber}
          onDownload={() => void handleDownloadReceiptPdf()}
          isDownloading={downloadingDocumentId === 'receipt'}
          onClose={() => setReceiptTarget(null)}
        />
      )}
    </>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────────────

export function RecordStudentPaymentModal({
  student,
  onClose,
  onSaved,
  onError,
}: {
  student: {
    studentId: string;
    studentName: string;
    balances: Array<{ currency: string; amount: number }>;
  };
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [currency, setCurrency] = useState(student.balances[0]?.currency ?? 'GHS');
  const selectedBalance = student.balances.find((balance) => balance.currency === currency)?.amount ?? 0;
  const [amount, setAmount] = useState(selectedBalance);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.resolve().then(() => {
      setAmount(selectedBalance);
    });
  }, [student.studentId, currency, selectedBalance]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSubmitting(true);
    try {
      await recordStudentPayment(token, student.studentId, {
        amount: Number(amount),
        method,
        currency,
        reference: reference.trim() || undefined,
        paidAt: paidAt || undefined,
        notes: notes.trim(),
      });
      await onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Record Payment</h2>
            <p className="text-xs text-gray-500">
              {student.studentName} · Balance {formatMoney(selectedBalance, currency)}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <p className="rounded-xl bg-purple-50 px-3 py-2 text-xs text-purple-800">
            Payment is recorded on the student account and reduces the oldest academic-year balance first. The description appears in history and on the receipt.
          </p>
          {student.balances.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Currency</label>
              <StyledSelect
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold"
              >
                {student.balances.map((balance) => (
                    <option key={balance.currency} value={balance.currency}>
                      {balance.currency} · {formatMoney(balance.amount, balance.currency)} due
                    </option>
                  ))}
              </StyledSelect>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Amount</label>
            <input
              required
              type="number"
              min={0.01}
              max={selectedBalance}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Method</label>
              <StyledSelect
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </StyledSelect>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Payment Date</label>
              <DatePicker value={paidAt} onChange={setPaidAt} placeholder="Select date" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Reference (optional)
            </label>
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="MoMo ID, bank slip, or receipt #"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Description
            </label>
            <input
              required
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What is this payment for?"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-full"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !notes.trim()}
              className="px-5 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white text-sm font-semibold rounded-full"
            >
              {submitting ? 'Saving…' : 'Save Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function StudentAccountBillPreview({
  target,
  schoolName,
  crestUrl,
  onDownload,
  isDownloading,
  onClose,
}: {
  target: CurrentBillPreviewTarget;
  schoolName: string;
  crestUrl?: string;
  onDownload: () => void;
  isDownloading: boolean;
  onClose: () => void;
}) {
  const { bill } = target;
  const totalOwed = bill.currentBalance + bill.previousBalance + bill.otherYearBalance;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-950/70 p-3 sm:p-6">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-white">
          <div>
            <p className="text-sm font-semibold">Current Bill Preview</p>
            <p className="text-xs text-white/70">Review the student account bill before downloading</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownload}
              disabled={isDownloading}
              className="inline-flex items-center gap-2 rounded-full bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {isDownloading ? 'Preparing PDF…' : 'Download Bill'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
              aria-label="Close current bill preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <article className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl">
          <div className="h-1 bg-purple-600" />
          <div className="p-5 sm:p-9">
            <header className="flex flex-wrap items-start justify-between gap-6 border-b border-gray-200 pb-6">
              <div className="flex items-center gap-4">
                {crestUrl ? (
                  <NextImage
                    src={crestUrl}
                    alt={`${schoolName} crest`}
                    width={64}
                    height={64}
                    unoptimized={!canOptimizeImage(crestUrl)}
                    className="h-16 w-16 object-contain"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-purple-50 text-2xl font-bold text-purple-700">
                    {schoolName.trim().charAt(0).toUpperCase() || 'S'}
                  </div>
                )}
                <p className="text-lg font-bold text-gray-900">{schoolName}</p>
              </div>
              <h2 className="text-xl font-bold text-gray-900">Student Bill</h2>
            </header>

            <section className="grid gap-5 border-b border-dashed border-gray-200 py-6 sm:grid-cols-2">
              <div>
                <p className="text-xs font-bold tracking-wide text-gray-400">Student</p>
                <p className="mt-2 text-base font-semibold text-gray-900">{target.studentName}</p>
                <p className="mt-1 text-sm text-gray-500">Student ID: {target.studentNumber || '—'}</p>
                <p className="mt-1 text-sm text-gray-500">Academic Year: {target.academicYearName}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-bold tracking-wide text-gray-400">Generated</p>
                <p className="mt-2 text-sm font-semibold text-gray-800">
                  {new Date().toLocaleDateString('en-GB')}
                </p>
              </div>
            </section>

            <section className="my-6 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-purple-50 px-5 py-4">
              <div>
                <p className="text-xs font-bold tracking-wide text-purple-700">Total Amount Due</p>
                <p className="mt-1 text-xl font-bold text-purple-900">
                  {formatMoney(totalOwed, bill.currency)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold tracking-wide text-gray-500">Account Status</p>
                <p className={`mt-1 text-sm font-bold ${totalOwed <= 0 ? 'text-emerald-700' : 'text-purple-800'}`}>
                  {totalOwed <= 0 ? 'Paid' : 'Outstanding'}
                </p>
              </div>
            </section>

            <section>
              <h3 className="mb-3 rounded-md bg-purple-50 px-4 py-2.5 text-xs font-bold tracking-wide text-purple-700">
                Current Academic Year Charges
              </h3>
              <div className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 bg-gray-100 px-4 py-3 text-xs font-bold text-gray-700">
                <span>#</span>
                <span>Fee Item</span>
                <span className="text-right">Amount ({bill.currency})</span>
              </div>
              {bill.items.length === 0 ? (
                <div className="border-b border-dashed border-gray-200 px-4 py-4 text-center text-sm text-gray-500">
                  No fees billed for this academic year.
                </div>
              ) : (
                bill.items.map((item, index) => (
                  <div
                    key={`${item.label}-${index}`}
                    className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-start gap-3 border-b border-dashed border-gray-200 px-4 py-4 text-sm text-gray-800"
                  >
                    <span className="font-semibold">{String(index + 1).padStart(2, '0')}</span>
                    <span className="break-words">{item.label}</span>
                    <span className="text-right font-medium tabular-nums">
                      {formatMoney(item.amount, bill.currency)}
                    </span>
                  </div>
                ))
              )}
              <div className="ml-auto mt-4 w-full max-w-sm space-y-3 text-sm">
                <div className="flex justify-between gap-4 text-gray-600">
                  <span>Sub Total</span>
                  <span className="tabular-nums">{formatMoney(bill.totalAmount, bill.currency)}</span>
                </div>
                {bill.discount > 0 && (
                  <div className="flex justify-between gap-4 text-gray-600">
                    <span>Waivers / Discounts</span>
                    <span className="tabular-nums">-{formatMoney(bill.discount, bill.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-4 text-gray-600">
                  <span>Paid Toward Current Year</span>
                  <span className="tabular-nums">{formatMoney(bill.amountPaid, bill.currency)}</span>
                </div>
                <div className="flex justify-between gap-4 border-t border-gray-200 pt-3 font-semibold text-gray-800">
                  <span>Current-Year Balance</span>
                  <span className="tabular-nums">{formatMoney(bill.currentBalance, bill.currency)}</span>
                </div>
              </div>
            </section>

            {(bill.arrearsByYear.length > 0 || bill.otherYearBalance > 0) && (
              <section className="mt-8">
                <h3 className="mb-2 rounded-md bg-purple-50 px-4 py-2.5 text-xs font-bold tracking-wide text-purple-700">
                  Previous-Year Arrears
                </h3>
                <div className="space-y-3">
                  {bill.arrearsByYear.map((arrears) => (
                    <div key={arrears.name} className="flex justify-between gap-4 border-b border-gray-100 py-2 text-sm">
                      <span className="text-gray-700">{arrears.name}</span>
                      <span className="font-medium tabular-nums text-gray-800">
                        {formatMoney(arrears.amount, bill.currency)}
                      </span>
                    </div>
                  ))}
                  {bill.otherYearBalance > 0 && (
                    <div className="flex justify-between gap-4 border-b border-gray-100 py-2 text-sm">
                      <span className="text-gray-700">Other Academic Year Balance</span>
                      <span className="font-medium tabular-nums text-gray-800">
                        {formatMoney(bill.otherYearBalance, bill.currency)}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            )}

            <div className="ml-auto mt-6 w-full max-w-sm border-t border-purple-100 pt-4">
              <div className="flex justify-between gap-4 text-base font-bold text-purple-900">
                <span>Total Amount Due</span>
                <span className="tabular-nums">{formatMoney(totalOwed, bill.currency)}</span>
              </div>
            </div>

            <p className="mt-8 border-t border-gray-200 pt-5 text-xs text-gray-500">
              Payments are recorded on the student account and are not assigned to individual bills.
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}

export function InvoiceDetailModal({
  invoice,
  schoolName,
  crestUrl,
  academicYearName,
  termName,
  onDownload,
  isDownloading,
  onClose,
}: {
  invoice: Invoice;
  schoolName: string;
  crestUrl?: string;
  academicYearName: string;
  termName?: string;
  onDownload: () => void;
  isDownloading: boolean;
  onClose: () => void;
}) {
  const { name, number } = getStudentName(invoice.studentId);
  const totalAmount = Math.max(0, invoice.totalAmount - invoice.discount);
  const billStatus = invoice.status === 'cancelled' ? 'Cancelled' : 'Issued';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-950/70 p-3 sm:p-6">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-white">
          <div>
            <p className="text-sm font-semibold">Bill Preview</p>
            <p className="text-xs text-white/70">A preview of the downloadable bill PDF</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownload}
              disabled={isDownloading}
              className="inline-flex items-center gap-2 rounded-full bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {isDownloading ? 'Preparing PDF…' : 'Download Bill'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
              aria-label="Close bill preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <article className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl">
          <div className="h-1 bg-purple-600" />
          <div className="p-5 sm:p-9">
            <header className="flex flex-wrap items-start justify-between gap-6 border-b border-gray-200 pb-6">
              <div className="flex items-center gap-4">
                {crestUrl ? (
                  <NextImage
                    src={crestUrl}
                    alt={`${schoolName} crest`}
                    width={64}
                    height={64}
                    unoptimized={!canOptimizeImage(crestUrl)}
                    className="h-16 w-16 object-contain"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-purple-50 text-2xl font-bold text-purple-700">
                    {schoolName.trim().charAt(0).toUpperCase() || 'S'}
                  </div>
                )}
                <p className="text-lg font-bold text-gray-900">{schoolName}</p>
              </div>
              <h2 className="text-xl font-bold text-gray-900">Student Bill</h2>
            </header>

            <section className="border-b border-dashed border-gray-200 py-6">
              <p className="text-xs font-bold tracking-wide text-gray-400">Student</p>
              <p className="mt-2 text-base font-semibold text-gray-900">{name}</p>
              <p className="mt-1 text-sm text-gray-500">Student ID: {number || '—'}</p>
              <p className="mt-1 text-sm text-gray-500">
                Academic Year: {academicYearName}{termName ? ` · ${termName}` : ''}
              </p>
              {invoice.dueDate && (
                <p className="mt-1 text-sm text-gray-500">Due Date: {formatDate(invoice.dueDate)}</p>
              )}
            </section>

            <section className="grid grid-cols-2 gap-4 border-b border-dashed border-gray-200 py-6 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-bold tracking-wide text-gray-400">Bill Number</p>
                <p className="mt-2 break-all text-sm font-semibold text-gray-900">{invoice.invoiceNumber}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wide text-gray-400">Issued Date</p>
                <p className="mt-2 text-sm font-semibold text-gray-900">{formatDate(invoice.issuedAt)}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wide text-gray-400">Bill Status</p>
                <span className={`mt-2 inline-flex rounded-md px-2 py-1 text-xs font-semibold ${
                  invoice.status === 'cancelled'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-purple-50 text-purple-700'
                }`}>
                  {billStatus}
                </span>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wide text-gray-400">Total Amount</p>
                <p className="mt-2 text-sm font-bold text-gray-900">{formatMoney(totalAmount, invoice.currency)}</p>
              </div>
            </section>

            <section className="pt-6">
              <div className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 bg-gray-100 px-4 py-3 text-xs font-bold text-gray-700">
                <span>#</span>
                <span>Fee Item</span>
                <span className="text-right">Amount ({invoice.currency})</span>
              </div>
              {invoice.items.length === 0 ? (
                <div className="border-b border-dashed border-gray-200 px-4 py-4 text-sm text-gray-500">
                  No fee items on this bill.
                </div>
              ) : (
                invoice.items.map((item, index) => (
                  <div
                    key={`${item.label}-${index}`}
                    className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-start gap-3 border-b border-dashed border-gray-200 px-4 py-4 text-sm text-gray-800"
                  >
                    <span className="font-semibold">{String(index + 1).padStart(2, '0')}</span>
                    <span className="break-words">{item.label}</span>
                    <span className="text-right font-medium tabular-nums">
                      {formatMoney(item.amount, invoice.currency)}
                    </span>
                  </div>
                ))
              )}

              <div className="ml-auto mt-4 w-full max-w-sm space-y-3 text-sm">
                <div className="flex justify-between gap-4 text-gray-600">
                  <span>Sub Total</span>
                  <span className="tabular-nums">{formatMoney(invoice.totalAmount, invoice.currency)}</span>
                </div>
                {invoice.discount > 0 && (
                  <div className="flex justify-between gap-4 text-gray-600">
                    <span>Waiver / Discount{invoice.discountReason ? ` (${invoice.discountReason})` : ''}</span>
                    <span className="tabular-nums">-{formatMoney(invoice.discount, invoice.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-gray-200 pt-3 font-bold text-gray-900">
                  <span>Total Amount</span>
                  <span className="tabular-nums">{formatMoney(totalAmount, invoice.currency)}</span>
                </div>
                <div className="flex justify-between gap-4 border-t border-purple-100 pt-3 font-semibold text-purple-800">
                  <span>Bill Balance Before Account Payments</span>
                  <span className="tabular-nums">{formatMoney(invoice.balance, invoice.currency)}</span>
                </div>
              </div>
            </section>

            <p className="mt-8 border-t border-gray-200 pt-5 text-xs text-gray-500">
              This bill is for reference. Payments are recorded on the student account and are not assigned to individual bills.
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}

export function StudentPaymentReceiptModal({
  payment,
  schoolName,
  crestUrl,
  studentName,
  studentNumber,
  onDownload,
  isDownloading,
  onClose,
}: {
  payment: {
    receiptNumber: string;
    amount: number;
    currency: string;
    method: PaymentMethod;
    reference?: string;
    notes?: string;
    paidAt: string;
  };
  schoolName: string;
  crestUrl?: string;
  studentName: string;
  studentNumber: string;
  onDownload: () => void;
  isDownloading: boolean;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-950/70 p-3 sm:p-6">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-white">
          <div>
            <p className="text-sm font-semibold">Receipt Preview</p>
            <p className="text-xs text-white/70">A preview of the downloadable receipt PDF</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownload}
              disabled={isDownloading}
              className="inline-flex items-center gap-2 rounded-full bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {isDownloading ? 'Preparing PDF…' : 'Download Receipt'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
              aria-label="Close receipt preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <article className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl">
          <div className="h-1 bg-purple-600" />
          <div className="p-5 sm:p-9">
            <header className="flex flex-wrap items-start justify-between gap-6 border-b border-gray-200 pb-6">
              <div className="flex items-center gap-4">
                {crestUrl ? (
                  <NextImage
                    src={crestUrl}
                    alt={`${schoolName} crest`}
                    width={64}
                    height={64}
                    unoptimized={!canOptimizeImage(crestUrl)}
                    className="h-16 w-16 object-contain"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-purple-50 text-2xl font-bold text-purple-700">
                    {schoolName.trim().charAt(0).toUpperCase() || 'S'}
                  </div>
                )}
                <div>
                  <p className="text-lg font-bold text-gray-900">{schoolName}</p>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <h2 className="text-xl font-bold text-gray-900">Payment Receipt</h2>
              </div>
            </header>

            <section className="border-b border-dashed border-gray-200 py-6">
              <div>
                <p className="text-xs font-bold tracking-wide text-gray-400">Student</p>
                <p className="mt-2 text-base font-semibold text-gray-900">{studentName}</p>
                <p className="mt-1 text-sm text-gray-500">Student ID: {studentNumber || '—'}</p>
              </div>
            </section>

            <section className="grid grid-cols-2 gap-4 border-b border-dashed border-gray-200 py-6 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-bold tracking-wide text-gray-400">Order Number</p>
                <p className="mt-2 break-all text-sm font-semibold text-gray-900">{payment.receiptNumber}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wide text-gray-400">Transaction Date</p>
                <p className="mt-2 text-sm font-semibold text-gray-900">{formatDateTime(payment.paidAt)}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wide text-gray-400">Payment Status</p>
                <span className="mt-2 inline-flex rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                  Success
                </span>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wide text-gray-400">Total Amount</p>
                <p className="mt-2 text-sm font-bold text-gray-900">
                  {formatMoney(payment.amount, payment.currency)}
                </p>
              </div>
            </section>

            <section className="pt-6">
              <div className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 bg-gray-100 px-4 py-3 text-xs font-bold text-gray-700">
                <span>#</span>
                <span>Fee Category</span>
                <span className="text-right">Amount ({payment.currency})</span>
              </div>
              <div className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-start gap-3 border-b border-dashed border-gray-200 px-4 py-4 text-sm text-gray-800">
                <span className="font-semibold">01</span>
                <span className="break-words">{payment.notes || 'Student account payment'}</span>
                <span className="text-right font-medium tabular-nums">
                  {formatMoney(payment.amount, payment.currency)}
                </span>
              </div>
              <div className="ml-auto mt-4 w-full max-w-sm space-y-3 text-sm">
                <div className="flex justify-between gap-4 text-gray-600">
                  <span>Sub Total</span>
                  <span className="tabular-nums">{formatMoney(payment.amount, payment.currency)}</span>
                </div>
                <div className="flex justify-between gap-4 border-t border-gray-200 pt-3 font-bold text-gray-900">
                  <span>Total Amount</span>
                  <span className="tabular-nums">{formatMoney(payment.amount, payment.currency)}</span>
                </div>
              </div>
            </section>

            <section className="mt-8 border-t border-gray-200 pt-6">
              <h3 className="text-xs font-bold tracking-wide text-purple-700">Payment Details</h3>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-gray-500">Payment Method</dt>
                  <dd className="mt-1 font-semibold text-gray-800">{PAYMENT_METHOD_LABELS[payment.method]}</dd>
                </div>
                {payment.reference && (
                  <div>
                    <dt className="text-xs text-gray-500">Reference</dt>
                    <dd className="mt-1 font-semibold text-gray-800">{payment.reference}</dd>
                  </div>
                )}
              </dl>
              <p className="mt-6 border-t border-gray-100 pt-4 text-xs text-gray-400">
                This payment has been recorded on the student account.
              </p>
            </section>
          </div>
        </article>
      </div>
    </div>
  );
}
