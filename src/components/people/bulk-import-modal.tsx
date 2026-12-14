'use client';

import { CheckCircle2, Download, FileSpreadsheet, Info, Loader2, TriangleAlert, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Modal } from '@/components/modal';
import { importPeople, type ImportKind, type ImportResult } from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';

/** The columns of each template, with the header names schools might use for them instead. */
const COLUMNS: Record<ImportKind, { field: string; header: string; aliases: string[]; example: string }[]> = {
  students: [
    { field: 'firstName', header: 'First Name', aliases: ['firstname', 'first', 'givenname', 'othernames'], example: 'Ama' },
    { field: 'middleName', header: 'Middle Name', aliases: ['middlename', 'middle'], example: '' },
    { field: 'lastName', header: 'Last Name', aliases: ['lastname', 'surname', 'familyname'], example: 'Mensah' },
    { field: 'gender', header: 'Gender', aliases: ['gender', 'sex'], example: 'Female' },
    { field: 'dateOfBirth', header: 'Date of Birth', aliases: ['dateofbirth', 'dob', 'birthdate', 'birthday'], example: '12/05/2016' },
    { field: 'parentName', header: 'Parent Name', aliases: ['parentname', 'guardianname', 'parent', 'guardian'], example: 'Akosua Mensah' },
    { field: 'parentPhone', header: 'Parent Phone', aliases: ['parentphone', 'guardianphone', 'phone', 'parentcontact', 'contact', 'phonenumber'], example: '0244123456' },
    { field: 'parentEmail', header: 'Parent Email', aliases: ['parentemail', 'guardianemail', 'email'], example: '' },
    { field: 'relationship', header: 'Relationship', aliases: ['relationship', 'relation'], example: 'Mother' },
  ],
  teachers: [
    { field: 'firstName', header: 'First Name', aliases: ['firstname', 'first', 'givenname', 'othernames'], example: 'Kofi' },
    { field: 'lastName', header: 'Last Name', aliases: ['lastname', 'surname', 'familyname'], example: 'Asante' },
    { field: 'email', header: 'Email', aliases: ['email', 'emailaddress'], example: 'kofi.asante@example.com' },
    { field: 'phone', header: 'Phone', aliases: ['phone', 'phonenumber', 'mobile', 'contact'], example: '0201234567' },
    { field: 'dateOfBirth', header: 'Date of Birth', aliases: ['dateofbirth', 'dob', 'birthdate'], example: '01/02/1990' },
  ],
};

const headerKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

/** A tiny CSV reader: commas, quoted cells (with "" for a quote) and line breaks inside quotes. */
function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cellText = '';
  let quoted = false;
  const source = input.replace(/^﻿/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cellText += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cellText += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cellText);
      cellText = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cellText);
      rows.push(row);
      row = [];
      cellText = '';
    } else cellText += char;
  }
  if (cellText || row.length) {
    row.push(cellText);
    rows.push(row);
  }
  return rows;
}

/** A cell as text: dates as 21/03/2014 (day first), whole numbers without decimals. */
function cellToText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(value.getUTCDate())}/${pad(value.getUTCMonth() + 1)}/${value.getUTCFullYear()}`;
  }
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(value);
  return String(value).trim();
}

async function readRows(file: File, kind: ImportKind): Promise<{ rows: Record<string, string>[]; missing: string[] }> {
  let table: string[][];
  if (/\.csv$/i.test(file.name)) {
    table = parseCsv(await file.text());
  } else {
    const { readSheet } = await import('read-excel-file/browser');
    table = (await readSheet(file)).map((row) => row.map(cellToText));
  }
  const nonEmpty = table.filter((row) => row.some((value) => value.trim()));
  const [header = [], ...body] = nonEmpty;
  const columns = COLUMNS[kind];
  const fieldAt = header.map((title) => {
    const titleKey = headerKey(title);
    return columns.find((column) => column.aliases.includes(titleKey) || headerKey(column.header) === titleKey)?.field;
  });
  const required = kind === 'students' ? ['firstName', 'lastName'] : ['firstName', 'lastName', 'email'];
  const missing = required
    .filter((field) => !fieldAt.includes(field))
    .map((field) => columns.find((column) => column.field === field)!.header);
  const rows = body.map((row) => {
    const record: Record<string, string> = {};
    fieldAt.forEach((field, index) => {
      if (field && row[index]?.trim()) record[field] = row[index].trim();
    });
    return record;
  });
  return { rows, missing };
}

function downloadTemplate(kind: ImportKind) {
  const columns = COLUMNS[kind];
  const quote = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  const csv = [columns.map((column) => quote(column.header)).join(','), columns.map((column) => quote(column.example)).join(',')].join('\r\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}\r\n`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = kind === 'students' ? 'Krakye - Pupils Import Template.csv' : 'Krakye - Teachers Import Template.csv';
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Bulk import from a spreadsheet (.xlsx or .csv): pick the file, see which rows are ready and
 * which have problems (nothing is saved yet), then import the ready ones.
 */
export function BulkImportModal({
  kind,
  open,
  onClose,
  onImported,
}: {
  kind: ImportKind;
  open: boolean;
  onClose: () => void;
  onImported: () => void | Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<'checking' | 'importing' | null>(null);
  const [sendWelcome, setSendWelcome] = useState(true);
  const noun = kind === 'students' ? 'pupil' : 'teacher';

  function reset() {
    setFileName('');
    setRows([]);
    setResult(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const token = getAccessToken();
    if (!token) return;
    setFileName(file.name);
    setResult(null);
    setBusy('checking');
    try {
      const read = await readRows(file, kind);
      if (read.missing.length) {
        toast.error(`The file needs ${read.missing.join(', ')} columns. Download the template to see the layout.`);
        reset();
        return;
      }
      if (read.rows.length === 0) {
        toast.error('The file has no rows under its headings.');
        reset();
        return;
      }
      if (read.rows.length > (kind === 'students' ? 1000 : 300)) {
        toast.error(`Import at most ${kind === 'students' ? 1000 : 300} ${noun}s at a time. Split the file and import each part.`);
        reset();
        return;
      }
      setRows(read.rows);
      setResult(await importPeople(token, kind, { rows: read.rows, commit: false }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'That file could not be read.');
      reset();
    } finally {
      setBusy(null);
    }
  }

  async function handleImport() {
    const token = getAccessToken();
    if (!token || !result || result.valid === 0) return;
    setBusy('importing');
    try {
      const done = await importPeople(token, kind, { rows, commit: true, ...(kind === 'teachers' ? { sendWelcome } : {}) });
      toast.success(`${done.imported ?? 0} ${noun}${done.imported === 1 ? '' : 's'} imported.`);
      reset();
      await onImported();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The import failed. Nothing was imported.');
    } finally {
      setBusy(null);
    }
  }

  const problems = result?.rows.filter((row) => row.errors.length > 0) ?? [];
  const checks = result?.rows.filter((row) => row.errors.length === 0 && row.warnings?.length) ?? [];

  return (
    <Modal
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      busy={busy !== null}
      size="lg"
      banner
      icon={FileSpreadsheet}
      title={kind === 'students' ? 'Import Pupils' : 'Import Teachers'}
      subtitle="From an Excel (.xlsx) or CSV file"
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            disabled={busy !== null}
            className="rounded-full border border-[var(--krakye-border)] px-4 py-2.5 text-xs font-semibold text-[var(--krakye-text)] hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={!result || result.valid === 0 || busy !== null}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--krakye-purple-deep)] disabled:opacity-50"
          >
            {busy === 'importing' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {result ? `Import ${result.valid} ${noun}${result.valid === 1 ? '' : 's'}` : 'Import'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <ol className="space-y-2.5">
          <Step number={1}>
            <button
              type="button"
              onClick={() => downloadTemplate(kind)}
              className="inline-flex items-center gap-1 font-semibold text-[var(--krakye-purple)] hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Download the template
            </button>{' '}
            and fill in one {noun} per row. Your own spreadsheet works too if its headings match.
          </Step>
          {kind === 'students' ? (
            <Step number={2}>
              Parents sign in with their phone, so a parent is matched by phone; brothers and sisters can share one.
              Student numbers are made for you. After importing, put pupils in their classes from Admissions, where
              you can enrol many at once.
            </Step>
          ) : (
            <Step number={2}>Teachers sign in to the Teacher app with their email, so every teacher needs one.</Step>
          )}
          <Step number={3}>Choose the file. Every row is checked first; nothing is saved until you press Import.</Step>
        </ol>

        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--krakye-border)] px-4 py-6 text-sm font-semibold text-[var(--krakye-text)] transition hover:border-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)]/40">
          {busy === 'checking' ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--krakye-purple)]" />
          ) : (
            <Upload className="h-4 w-4 text-[var(--krakye-purple)]" />
          )}
          {busy === 'checking' ? 'Checking…' : fileName || 'Choose a file'}
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={(event) => void handleFile(event)}
            className="sr-only"
          />
        </label>

        {result ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                {result.valid - checks.length} ready
              </span>
              {checks.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 font-semibold text-sky-800">
                  <Info className="h-4 w-4" />
                  {checks.length} to check, will import
                </span>
              ) : null}
              {result.invalid > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-800">
                  <TriangleAlert className="h-4 w-4" />
                  {result.invalid} with problems, skipped
                </span>
              ) : null}
            </div>
            {problems.length > 0 ? (
              <div className="max-h-64 overflow-auto rounded-2xl border border-[var(--krakye-border)]">
                <table className="w-full min-w-[480px] text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--krakye-bg)] font-semibold text-[var(--krakye-muted)]">
                    <tr>
                      <th className="w-14 px-3 py-2 font-semibold">Row</th>
                      <th className="px-3 py-2 font-semibold">Name</th>
                      <th className="px-3 py-2 font-semibold">Problem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--krakye-border)]">
                    {problems.map((row) => (
                      <tr key={row.row}>
                        <td className="px-3 py-2 tabular-nums text-[var(--krakye-muted)]">{row.row}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-semibold text-[var(--krakye-text)]">{row.label}</td>
                        <td className="px-3 py-2 text-amber-800">{row.errors.join(' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {checks.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--krakye-text)]">Please check these before importing</p>
                <div className="max-h-56 overflow-auto rounded-2xl border border-sky-100">
                  <table className="w-full min-w-[480px] text-left text-xs">
                    <thead className="sticky top-0 bg-sky-50 font-semibold text-sky-900/70">
                      <tr>
                        <th className="w-14 px-3 py-2 font-semibold">Row</th>
                        <th className="px-3 py-2 font-semibold">Name</th>
                        <th className="px-3 py-2 font-semibold">What Will Happen</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100">
                      {checks.map((row) => (
                        <tr key={row.row}>
                          <td className="px-3 py-2 tabular-nums text-[var(--krakye-muted)]">{row.row}</td>
                          <td className="whitespace-nowrap px-3 py-2 font-semibold text-[var(--krakye-text)]">{row.label}</td>
                          <td className="px-3 py-2 text-sky-900">{row.warnings!.join(' ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
            {problems.length > 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">
                Fix these rows in your file and choose it again, or import the ready ones now and the rest later.
              </p>
            ) : null}
            {kind === 'teachers' ? (
              <label className="flex items-center gap-2 text-sm text-[var(--krakye-text)]">
                <input type="checkbox" checked={sendWelcome} onChange={(event) => setSendWelcome(event.target.checked)} />
                Email each teacher how to get the Teacher app and sign in
              </label>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <li className="flex gap-3 text-sm leading-relaxed text-[var(--krakye-muted)]">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
        {number}
      </span>
      <span>{children}</span>
    </li>
  );
}
