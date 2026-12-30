'use client';

import { Award, Download, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/modal';
import { getStudentReportCard, type Term } from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { ReportCardDocument } from './report-card-document';
import { toReportCardData, type ReportCardData } from './report-card-format';
import { downloadReportCardPdf } from './report-card-pdf';

/** The term to open on: the latest one that has begun, else the first. */
function defaultTermId(terms: Term[]): string {
  const today = new Date().toISOString().slice(0, 10);
  const begun = terms.filter((t) => t.startDate.slice(0, 10) <= today);
  return (begun[begun.length - 1] ?? terms[0])?._id ?? '';
}

/**
 * One pupil's report card for a year, a term at a time, with a PDF download.
 * Opened from the pupil's Academic Journey.
 */
export function StudentReportCardModal({
  open,
  onClose,
  studentId,
  studentName,
  academicYearName,
  terms,
}: {
  open: boolean;
  onClose: () => void;
  studentId: string;
  studentName: string;
  academicYearName: string;
  /** The year's terms. */
  terms: Term[];
}) {
  const sortedTerms = useMemo(() => [...terms].sort((a, b) => a.sequence - b.sequence), [terms]);
  const [pickedTermId, setPickedTermId] = useState('');
  const termId = sortedTerms.some((t) => t._id === pickedTermId) ? pickedTermId : defaultTermId(sortedTerms);
  const [card, setCard] = useState<{ termId: string; data: ReportCardData | null } | null>(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open || !termId) return;
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    void Promise.resolve().then(async () => {
      setError('');
      try {
        const res = await getStudentReportCard(token, studentId, termId);
        if (active) setCard({ termId, data: toReportCardData(res, academicYearName) });
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'The report card could not be loaded.');
      }
    });
    return () => {
      active = false;
    };
  }, [open, studentId, termId, academicYearName]);

  const data = card?.termId === termId ? card.data : undefined;
  const loading = Boolean(termId) && data === undefined && !error;

  async function download() {
    if (!data) return;
    setDownloading(true);
    try {
      await downloadReportCardPdf(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The report card could not be downloaded.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={downloading}
      size="xl"
      icon={Award}
      title={studentName}
      subtitle={`Report Card · ${academicYearName}`}
      footer={
        data ? (
          <button
            type="button"
            onClick={() => void download()}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 cursor-pointer disabled:cursor-wait"
          >
            {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Download PDF
          </button>
        ) : null
      }
    >
      {sortedTerms.length > 1 ? (
        <div role="tablist" aria-label="Term" className="mb-4 flex flex-wrap gap-2">
          {sortedTerms.map((t) => {
            const selected = t._id === termId;
            return (
              <button
                key={t._id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setPickedTermId(t._id);
                  setError('');
                }}
                className={`h-[34px] rounded-full border px-4 text-xs font-semibold transition cursor-pointer ${
                  selected
                    ? 'border-[var(--krakye-purple)] bg-[var(--krakye-purple)]/10 text-[var(--krakye-purple-deep)]'
                    : 'border-[var(--krakye-border)] bg-white text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/50'
                }`}
              >
                {t.name}
              </button>
            );
          })}
        </div>
      ) : null}

      {sortedTerms.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">This academic year has no terms yet.</p>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600">{error}</p>
      ) : loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--krakye-purple)]" />
          Loading the report card...
        </div>
      ) : data ? (
        <div className="rounded-2xl bg-gray-100 p-3 sm:p-5">
          <ReportCardDocument data={data} />
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-gray-500">
          There is no report card for this term yet: no marks have been recorded.
        </p>
      )}
    </Modal>
  );
}
