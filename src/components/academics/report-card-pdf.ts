import { jsPDF } from 'jspdf';
import { loadCrestDataUrl, pdfFileName } from '@/components/fees/student-fee-account';
import {
  billTable,
  contactLine,
  formatDate,
  fullName,
  genderLabel,
  gradeFor,
  guardianLine,
  mark,
  ordinal,
  overall,
  scaleRows,
  type ReportCardData,
} from './report-card-format';

type Rgb = [number, number, number];
const INK: Rgb = [17, 24, 39];
const MUTED: Rgb = [107, 114, 128];
const LINE: Rgb = [209, 213, 219];
const HEAD: Rgb = [243, 244, 246];
const PURPLE: Rgb = [124, 58, 237];
const DEEP: Rgb = [94, 23, 235];

const LEFT = 14;
const BOTTOM = 284;

async function safeImage(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    return await loadCrestDataUrl(url);
  } catch {
    return null;
  }
}

/** Draws one bordered table row; cells are [text, width, align, bold]. Returns the next y. */
function tableRow(
  pdf: jsPDF,
  y: number,
  cells: Array<{ text: string; width: number; align?: 'left' | 'center' | 'right' | 'grade'; bold?: boolean }>,
  fill?: Rgb,
  left = LEFT,
): number {
  let x = left;
  const wrapped = cells.map((cell) => pdf.splitTextToSize(cell.text, cell.width - 3) as string[]);
  const height = Math.max(7, ...wrapped.map((lines) => lines.length * 3.8 + 3.2));
  if (fill) {
    pdf.setFillColor(...fill);
    pdf.rect(left, y, cells.reduce((sum, c) => sum + c.width, 0), height, 'F');
  }
  pdf.setDrawColor(...LINE);
  cells.forEach((cell, index) => {
    pdf.rect(x, y, cell.width, height);
    pdf.setFont('helvetica', cell.bold ? 'bold' : 'normal');
    pdf.setTextColor(...INK);
    // 'grade': left-aligned in a slot centred in the column, so "A" and "A+" line up letter under letter.
    const textX = cell.align === 'center'
      ? x + cell.width / 2
      : cell.align === 'grade'
        ? x + cell.width / 2 - 2.2
        : cell.align === 'right'
          ? x + cell.width - 1.8
          : x + 1.8;
    pdf.text(wrapped[index], textX, y + 4.8, {
      align: cell.align === 'center' ? 'center' : cell.align === 'right' ? 'right' : 'left',
    });
    x += cell.width;
  });
  return y + height;
}

/** Builds the same report card as the on-screen one, on one A4 page where it fits. */
export async function downloadReportCardPdf(data: ReportCardData) {
  const { profile, term, gradeScale, academicYearName } = data;
  const name = fullName(profile, 'Pupil');
  const [crest, photo] = await Promise.all([
    safeImage(profile?.school.crestUrl),
    safeImage(profile?.student.photoUrl),
  ]);

  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const width = pdf.internal.pageSize.getWidth();
  const contentWidth = width - LEFT * 2;
  const right = width - LEFT;

  const ensureRoom = (y: number, needed: number) => {
    if (y + needed <= BOTTOM) return y;
    pdf.addPage();
    return 16;
  };

  // Letterhead
  pdf.setFillColor(...PURPLE);
  pdf.rect(0, 0, width, 3, 'F');
  if (crest) pdf.addImage(crest, 'PNG', LEFT, 9, 22, 22);
  if (photo) {
    pdf.addImage(photo, 'PNG', right - 19, 9, 19, 22);
    pdf.setDrawColor(...LINE);
    pdf.rect(right - 19, 9, 19, 22);
  }
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.setTextColor(...DEEP);
  pdf.text(profile?.school.name ?? 'School', width / 2, 16, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(...MUTED);
  let headY = 21.5;
  const address = profile?.school.contact.address;
  if (address) {
    pdf.text(pdf.splitTextToSize(address, 120), width / 2, headY, { align: 'center' });
    headY += 4.5;
  }
  const contact = contactLine(profile);
  if (contact) pdf.text(contact, width / 2, headY, { align: 'center' });
  pdf.setDrawColor(...INK);
  pdf.setLineWidth(0.6);
  pdf.line(LEFT, 35, right, 35);
  pdf.setLineWidth(0.2);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(...INK);
  pdf.text(`Academic Year ${academicYearName}`, width / 2, 42, { align: 'center' });
  pdf.setFontSize(10);
  pdf.setTextColor(55, 65, 81);
  pdf.text(`${term.termName} Report Card · ${term.className}`, width / 2, 47.5, { align: 'center' });
  let y = 51;
  if (!term.final) {
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(8.5);
    pdf.setTextColor(180, 83, 9);
    pdf.text('Provisional: not yet released to parents', width / 2, 52.5, { align: 'center' });
    y = 55;
  }

  // Position in class, the headline, with the number on roll beside it
  {
    const boxTop = y + 1;
    const half = contentWidth / 2;
    pdf.setDrawColor(...LINE);
    pdf.rect(LEFT, boxTop, contentWidth, 17);
    pdf.line(LEFT + half, boxTop, LEFT + half, boxTop + 17);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(...MUTED);
    pdf.text('Position in Class', LEFT + half / 2, boxTop + 5, { align: 'center' });
    pdf.text('Number on Roll', LEFT + half * 1.5, boxTop + 5, { align: 'center' });
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.setTextColor(...INK);
    pdf.text(term.classPosition ? ordinal(term.classPosition) : '—', LEFT + half / 2, boxTop + 13.5, { align: 'center' });
    pdf.setFontSize(12);
    pdf.setTextColor(55, 65, 81);
    pdf.text(term.classSize ? String(term.classSize) : '—', LEFT + half * 1.5, boxTop + 13, { align: 'center' });
    y = boxTop + 17 + 3;
  }

  // Pupil details
  const details: Array<[string, string]> = [
    ['Name of Pupil', name],
    ['Class', term.className],
    ['Student Number', profile?.student.studentNumber ?? '—'],
    ['Parent / Guardian', guardianLine(profile)],
    ['Date of Birth', formatDate(profile?.student.dateOfBirth)],
    ['Attendance', term.attendance ? `${term.attendance.present} of ${term.attendance.total} days` : '—'],
    ['Gender', genderLabel(profile?.student.gender)],
    ['Next Term Begins', formatDate(term.nextTermBegins)],
  ];
  pdf.setFontSize(9);
  y += 3;
  for (let i = 0; i < details.length; i += 2) {
    let rowHeight = 5.5;
    [details[i], details[i + 1]].forEach(([label, value], col) => {
      const x = LEFT + col * (contentWidth / 2);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(...MUTED);
      pdf.text(label, x, y);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(...INK);
      const lines = pdf.splitTextToSize(value, contentWidth / 2 - 36) as string[];
      pdf.text(lines, x + 33, y);
      rowHeight = Math.max(rowHeight, lines.length * 4 + 1.5);
    });
    y += rowHeight;
  }

  // Subjects
  y += 2;
  pdf.setFontSize(8.5);
  const cols = { subject: 50, sba: 22, exam: 22, total: 20, grade: 15, position: 18 };
  const remarkWidth = contentWidth - Object.values(cols).reduce((a, b) => a + b, 0);
  const header = () =>
    tableRow(pdf, y, [
      { text: 'Subject', width: cols.subject, bold: true },
      { text: 'Class Score', width: cols.sba, align: 'center', bold: true },
      { text: 'Exam', width: cols.exam, align: 'center', bold: true },
      { text: 'Total (100)', width: cols.total, align: 'center', bold: true },
      { text: 'Grade', width: cols.grade, align: 'center', bold: true },
      { text: 'Position', width: cols.position, align: 'center', bold: true },
      { text: 'Remark', width: remarkWidth, bold: true },
    ], HEAD);
  y = header();
  for (const subject of term.subjects) {
    if (y + 8 > BOTTOM) {
      pdf.addPage();
      y = 16;
      y = header();
    }
    y = tableRow(pdf, y, [
      { text: subject.name, width: cols.subject },
      { text: subject.sba !== null ? `${mark(subject.sba)} /${subject.sbaOutOf}` : '—', width: cols.sba, align: 'center' },
      { text: subject.exam !== null ? `${mark(subject.exam)} /${subject.examOutOf}` : '—', width: cols.exam, align: 'center' },
      { text: mark(subject.percentage), width: cols.total, align: 'center', bold: true },
      { text: subject.letterGrade ?? '—', width: cols.grade, align: 'grade', bold: true },
      { text: subject.rank ? ordinal(subject.rank) : '—', width: cols.position, align: 'center' },
      { text: subject.gradeRemark ?? '', width: remarkWidth },
    ]);
  }
  const totals = overall(term);
  const overallGrade = gradeFor(totals.average, gradeScale);
  y = ensureRoom(y, 8);
  y = tableRow(pdf, y, [
    { text: `Total Marks: ${totals.total !== null ? `${mark(totals.total)} of ${totals.outOf}` : '—'}`, width: cols.subject + cols.sba + cols.exam, bold: true },
    { text: totals.average !== null ? `${mark(totals.average)}%` : '—', width: cols.total, align: 'center', bold: true },
    { text: overallGrade?.grade ?? '—', width: cols.grade, align: 'grade', bold: true },
    { text: '', width: cols.position + remarkWidth },
  ], [249, 250, 251]);

  // Remarks
  const notes = term.notes;
  y += 6;
  pdf.setFontSize(9);
  const remark = (label: string, value: string) => {
    const lines = pdf.splitTextToSize(value || '—', contentWidth - 46) as string[];
    y = ensureRoom(y, lines.length * 4.2 + 2);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(...INK);
    pdf.text(label, LEFT, y);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(31, 41, 55);
    pdf.text(lines, LEFT + 46, y);
    y += lines.length * 4.2 + 2;
  };
  remark('Conduct', notes?.conduct ?? '');
  remark('Interest', notes?.interest ?? '');
  remark("Class Teacher's Remarks", notes?.classTeacherRemark ?? '');
  remark("Headteacher's Remarks", notes?.headteacherRemark ?? '');

  // Signatures
  y = ensureRoom(y + 16, 8);
  const slot = contentWidth / 3;
  pdf.setDrawColor(156, 163, 175);
  pdf.setFontSize(8.5);
  pdf.setTextColor(55, 65, 81);
  ['Class Teacher', 'Headteacher', 'Parent / Guardian'].forEach((who, index) => {
    const x = LEFT + index * slot;
    pdf.line(x + 4, y, x + slot - 4, y);
    pdf.text(`Signature of ${who}`, x + slot / 2, y + 4.5, { align: 'center' });
  });
  y += 12;

  // Grading scale
  const rows = scaleRows(gradeScale);
  if (rows.length > 0) {
    y = ensureRoom(y, 12 + rows.length * 7);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(...INK);
    pdf.text('Grading Scale', LEFT, y);
    y += 2;
    pdf.setFontSize(8.5);
    const gradeCols = [30, 25, contentWidth - 55];
    y = tableRow(pdf, y, [
      { text: 'Marks', width: gradeCols[0], bold: true },
      { text: 'Grade', width: gradeCols[1], bold: true },
      { text: 'Remark', width: gradeCols[2], bold: true },
    ], HEAD);
    for (const row of rows) {
      y = tableRow(pdf, y, [
        { text: row.range, width: gradeCols[0] },
        { text: row.grade, width: gradeCols[1], bold: true },
        { text: row.remark, width: gradeCols[2] },
      ]);
    }
  }

  // Bill, under the grading scale
  const bill = billTable(term.bill);
  if (bill) {
    y = ensureRoom(y + 6, 16 + (bill.items.length + bill.summary.length) * 7);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(...INK);
    pdf.text('Bill', LEFT, y);
    y += 2;
    pdf.setFontSize(8.5);
    const billCols = [12, contentWidth - 12 - 40, 40];
    y = tableRow(pdf, y, [
      { text: '#', width: billCols[0], align: 'center', bold: true },
      { text: 'Description', width: billCols[1], bold: true },
      { text: `Amount (${bill.currency})`, width: billCols[2], align: 'right', bold: true },
    ], HEAD);
    bill.items.forEach((item, index) => {
      y = ensureRoom(y, 7);
      y = tableRow(pdf, y, [
        { text: String(index + 1), width: billCols[0], align: 'center' },
        { text: item.arrear ? `${item.label} (${item.arrear})` : item.label, width: billCols[1] },
        { text: item.amount, width: billCols[2], align: 'right' },
      ]);
    });
    for (const row of bill.summary) {
      y = ensureRoom(y, 7);
      y = tableRow(pdf, y, [
        { text: row.label, width: billCols[0] + billCols[1], align: 'right', bold: true },
        { text: row.amount, width: billCols[2], align: 'right', bold: true },
      ], row.strong ? [249, 250, 251] : undefined);
    }
  }

  pdf.save(pdfFileName(name, `${term.termName} Report Card`, academicYearName));
}
