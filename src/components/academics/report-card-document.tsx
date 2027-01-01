import {
  billTable,
  contactLines,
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
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { GradeText } from '@/components/grade-text';

/**
 * A pupil's term report card laid out like a printed one: letterhead, the pupil's details, a
 * table of subjects, the class position, remarks, signatures and the grading scale.
 */
export function ReportCardDocument({ data }: { data: ReportCardData }) {
  const { profile, term, gradeScale, academicYearName } = data;
  const school = profile?.school;
  const name = fullName(profile, 'Pupil');
  const totals = overall(term);
  const overallGrade = gradeFor(totals.average, gradeScale);
  const notes = term.notes;
  const bill = billTable(term.bill);
  const initials = name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();

  const detail = (label: string, value: string) => (
    <div className="flex gap-2 py-0.5">
      <span className="w-32 shrink-0 text-gray-500">{label}</span>
      <span className="font-semibold text-gray-900">{value}</span>
    </div>
  );

  return (
    <article className="mx-auto w-full max-w-[820px] bg-white text-[12px] leading-snug text-gray-900 shadow-sm ring-1 ring-gray-200">
      <div className="h-1.5 bg-[var(--krakye-purple)]" />
      <div className="px-8 pb-8 pt-6 sm:px-10">
        {/* Letterhead */}
        <header className="flex items-center gap-5 border-b-2 border-gray-900 pb-4">
          {school?.crestUrl ? (
            <NextImage src={school.crestUrl} width={80} height={80} unoptimized={!canOptimizeImage(school.crestUrl)} alt="" className="h-20 w-20 shrink-0 object-contain" />
          ) : (
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[var(--krakye-tint)] text-2xl font-bold text-[var(--krakye-purple)]">
              {(school?.name ?? 'S').charAt(0)}
            </span>
          )}
          <div className="min-w-0 flex-1 text-center">
            <h1 className="text-[22px] font-bold leading-tight tracking-tight text-[var(--krakye-purple-deep)]">
              {school?.name ?? 'School'}
            </h1>
            {contactLines(profile).map((line, i) => (
              <p key={line} className={`text-[8px] leading-[11px] text-gray-600 ${i === 0 ? 'mt-1' : ''}`}>
                {line}
              </p>
            ))}
          </div>
          {profile?.student.photoUrl ? (
            <NextImage src={profile.student.photoUrl} width={68} height={80} unoptimized={!canOptimizeImage(profile.student.photoUrl)} alt="" className="h-20 w-[68px] shrink-0 rounded-md object-cover ring-1 ring-gray-300" />
          ) : (
            <span className="flex h-20 w-[68px] shrink-0 items-center justify-center rounded-md bg-gray-100 text-lg font-bold text-gray-400 ring-1 ring-gray-300">
              {initials}
            </span>
          )}
        </header>

        <div className="py-4 text-center">
          <p className="text-[15px] font-bold">Academic Year {academicYearName}</p>
          <p className="mt-0.5 font-semibold text-gray-700">
            {term.termName} Report Card · {term.className}
          </p>
          {!term.final ? (
            <p className="mx-auto mt-2 inline-block rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
              Provisional: not yet released to parents
            </p>
          ) : null}
        </div>

        {/* Position in class: the headline of the report card */}
        <section className="mb-4 grid grid-cols-2 border border-gray-300">
          <div className="border-r border-gray-300 px-4 py-2.5 text-center">
            <p className="text-gray-500">Position in Class</p>
            <p className="text-[26px] font-extrabold leading-tight text-gray-900">
              {term.classPosition ? ordinal(term.classPosition) : '—'}
            </p>
          </div>
          <div className="px-4 py-2.5 text-center">
            <p className="text-gray-500">Number on Roll</p>
            <p className="mt-[5px] text-[17px] font-semibold leading-tight text-gray-700 tabular-nums">
              {term.classSize || '—'}
            </p>
          </div>
        </section>

        {/* Pupil details */}
        <section className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          <div>
            {detail('Name of Pupil', name)}
            {detail('Student Number', profile?.student.studentNumber ?? '—')}
            {detail('Date of Birth', formatDate(profile?.student.dateOfBirth))}
            {detail('Gender', genderLabel(profile?.student.gender))}
          </div>
          <div>
            {detail('Class', term.className)}
            {detail('Parent / Guardian', guardianLine(profile))}
            {detail('Attendance', term.attendance ? `${term.attendance.present} of ${term.attendance.total} days` : '—')}
            {detail('Next Term Begins', formatDate(term.nextTermBegins))}
          </div>
        </section>

        {/* Subjects */}
        <table className="mt-5 w-full border-collapse text-[11.5px]">
          <thead>
            <tr className="bg-gray-100 text-gray-700">
              <th className="border border-gray-300 px-2.5 py-2 text-left font-semibold">Subject</th>
              <th className="border border-gray-300 px-2 py-2 text-center font-semibold">Class Score</th>
              <th className="border border-gray-300 px-2 py-2 text-center font-semibold">Exam</th>
              <th className="border border-gray-300 px-2 py-2 text-center font-semibold">Total (100)</th>
              <th className="border border-gray-300 px-2 py-2 text-center font-semibold">Grade</th>
              <th className="border border-gray-300 px-2 py-2 text-center font-semibold">Position</th>
              <th className="border border-gray-300 px-2.5 py-2 text-left font-semibold">Remark</th>
            </tr>
          </thead>
          <tbody>
            {term.subjects.map((subject) => (
              <tr key={subject.subjectId}>
                <td className="border border-gray-300 px-2.5 py-1.5 font-medium">{subject.name}</td>
                <td className="border border-gray-300 px-2 py-1.5 text-center tabular-nums">
                  {mark(subject.sba)}
                  {subject.sba !== null ? <span className="text-gray-400"> /{subject.sbaOutOf}</span> : null}
                </td>
                <td className="border border-gray-300 px-2 py-1.5 text-center tabular-nums">
                  {mark(subject.exam)}
                  {subject.exam !== null ? <span className="text-gray-400"> /{subject.examOutOf}</span> : null}
                </td>
                <td className="border border-gray-300 px-2 py-1.5 text-center font-semibold tabular-nums">
                  {mark(subject.percentage)}
                </td>
                <td className="border border-gray-300 px-2 py-1.5 text-center">
                  <GradeText grade={subject.letterGrade ?? '—'} />
                </td>
                <td className="border border-gray-300 px-2 py-1.5 text-center tabular-nums">
                  {subject.rank ? ordinal(subject.rank) : '—'}
                </td>
                <td className="border border-gray-300 px-2.5 py-1.5 text-gray-700">{subject.gradeRemark ?? ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-gray-50 font-semibold">
              <td className="border border-gray-300 px-2.5 py-2" colSpan={3}>
                Total Marks: {totals.total !== null ? `${mark(totals.total)} of ${totals.outOf}` : '—'}
              </td>
              <td className="border border-gray-300 px-2 py-2 text-center tabular-nums">
                {totals.average !== null ? `${mark(totals.average)}%` : '—'}
              </td>
              <td className="border border-gray-300 px-2 py-2 text-center">
                <GradeText grade={overallGrade?.grade ?? '—'} />
              </td>
              <td className="border border-gray-300 px-2.5 py-2" colSpan={2} />
            </tr>
          </tfoot>
        </table>

        {/* Remarks */}
        <section className="mt-5 space-y-2">
          <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
            {detail('Conduct', notes?.conduct || '—')}
            {detail('Interest', notes?.interest || '—')}
          </div>
          <p>
            <span className="font-semibold">Class Teacher&apos;s Remarks: </span>
            <span className="text-gray-800">{notes?.classTeacherRemark || '—'}</span>
          </p>
          <p>
            <span className="font-semibold">Headteacher&apos;s Remarks: </span>
            <span className="text-gray-800">{notes?.headteacherRemark || '—'}</span>
          </p>
        </section>

        {/* Signatures */}
        <section className="mt-12 grid grid-cols-3 gap-8 text-center text-gray-700">
          {['Class Teacher', 'Headteacher', 'Parent / Guardian'].map((who) => (
            <div key={who}>
              <div className="border-t border-gray-400 pt-1.5">Signature of {who}</div>
            </div>
          ))}
        </section>

        {/* Grading scale */}
        {gradeScale.length > 0 ? (
          <section className="mt-8">
            <p className="mb-1.5 font-semibold">Grading Scale</p>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-gray-100 text-gray-700">
                  <th className="border border-gray-300 px-2 py-1.5 text-left font-semibold">Marks</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-left font-semibold">Grade</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-left font-semibold">Remark</th>
                </tr>
              </thead>
              <tbody>
                {scaleRows(gradeScale).map((row) => (
                  <tr key={row.grade}>
                    <td className="border border-gray-300 px-2 py-1 tabular-nums">{row.range}</td>
                    <td className="border border-gray-300 px-2 py-1 font-semibold">{row.grade}</td>
                    <td className="border border-gray-300 px-2 py-1 text-gray-700">{row.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        {/* Bill */}
        {bill ? (
          <section className="mt-8">
            <p className="mb-1.5 font-semibold">Bill</p>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-gray-100 text-gray-700">
                  <th className="w-10 border border-gray-300 px-2 py-1.5 text-center font-semibold">#</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-left font-semibold">Description</th>
                  <th className="w-36 border border-gray-300 px-2 py-1.5 text-right font-semibold">Amount ({bill.currency})</th>
                </tr>
              </thead>
              <tbody>
                {bill.items.map((item, index) => (
                  <tr key={`${item.label}-${index}`}>
                    <td className="border border-gray-300 px-2 py-1 text-center tabular-nums text-gray-500">{index + 1}</td>
                    <td className="border border-gray-300 px-2 py-1">
                      {item.label}
                      {item.arrear ? (
                        <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                          {item.arrear}
                        </span>
                      ) : null}
                    </td>
                    <td className="border border-gray-300 px-2 py-1 text-right tabular-nums">{item.amount}</td>
                  </tr>
                ))}
                {bill.summary.map((row) => (
                  <tr key={row.label} className={row.strong ? 'bg-gray-50 font-bold' : 'font-semibold'}>
                    <td className="border border-gray-300 px-2 py-1 text-right" colSpan={2}>{row.label}</td>
                    <td className="border border-gray-300 px-2 py-1 text-right tabular-nums">{row.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}
      </div>
    </article>
  );
}
