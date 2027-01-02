'use client';

import { AlertTriangle, ClipboardCheck } from 'lucide-react';
import Link from 'next/link';
import { formatMoney } from '@/components/fees/student-fee-account';
import { Modal, ModalAction, ModalCancel } from '@/components/modal';
import type { ClassNextTermFees, NextTermBillCoverage } from '@/lib/api-client';

const PRIMARY_LINK = 'rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--krakye-purple-deep)]';

/** Opens the New Fee Item form with next term and these grades already chosen. */
function addFeesHref(nextTerm: NonNullable<NextTermBillCoverage['nextTerm']>, gradeIds: string[]): string {
  const params = new URLSearchParams({
    tab: 'structures', new: '1', yearId: nextTerm.academicYearId, termId: nextTerm.id,
  });
  if (gradeIds.length > 0) params.set('grades', gradeIds.join(','));
  return `/dashboard/fees?${params.toString()}`;
}

/**
 * Releasing one class's results. Report cards carry next term's fees, so this first shows what the
 * class has been billed and who hasn't been. Missing fees are a warning: the admin can add them,
 * or release without them.
 */
export function NextTermFeesModal({
  className,
  termName,
  coverage,
  fees,
  releasing,
  onClose,
  onRelease,
}: {
  className: string;
  termName: string;
  coverage: NextTermBillCoverage;
  fees: ClassNextTermFees;
  releasing: boolean;
  onClose: () => void;
  onRelease: () => void;
}) {
  const { nextTerm } = coverage;
  const gradeIds = [...new Set(fees.missing.flatMap((pupil) => (pupil.nextGradeLevelId ? [pupil.nextGradeLevelId] : [])))];

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={fees.ready ? ClipboardCheck : AlertTriangle}
      title={`Release ${className} Results${fees.ready ? '' : " Without Next Term's Fees"}?`}
      subtitle={`${termName} report cards go out to parents, who get a notification on their phone. This can't be undone.`}
      busy={releasing}
      footer={
        <>
          <ModalCancel onClick={onClose} disabled={releasing} />
          {fees.ready ? (
            <ModalAction onClick={onRelease} disabled={releasing}>
              {releasing ? 'Releasing...' : 'Release Results'}
            </ModalAction>
          ) : (
            <>
              <button
                type="button"
                onClick={onRelease}
                disabled={releasing}
                className="cursor-pointer rounded-full border border-purple-200 bg-white px-4 py-2 text-xs font-semibold text-[var(--krakye-purple)] hover:border-[var(--krakye-purple)] disabled:cursor-wait disabled:opacity-50"
              >
                {releasing ? 'Releasing...' : 'Release Without Fees'}
              </button>
              {nextTerm ? (
                <Link href={addFeesHref(nextTerm, gradeIds)} className={PRIMARY_LINK}>Add Fees</Link>
              ) : (
                <Link href="/dashboard/academics-setup" className={PRIMARY_LINK}>Create Next Term</Link>
              )}
            </>
          )}
        </>
      }
    >
      <div className="space-y-5 pb-1 text-gray-700">
        {fees.ready ? null : !nextTerm ? (
          <p className="text-xs">
            No term has been set up after {termName}, so the report cards go out without next term&apos;s fees.
          </p>
        ) : (
          <section>
            <h3 className="mb-1 text-sm font-bold text-gray-900">
              Not Billed for {nextTerm.name} ({fees.missing.length} of {fees.students})
            </h3>
            <p className="mb-2 text-xs text-gray-500">
              These report cards go out without next term&apos;s fees. Fees added later still show in the parent app.
              {coverage.lastTermOfYear
                ? ` ${nextTerm.name} is in a new year, so pupils have to be promoted before fees for their new class reach them.`
                : ''}
              {fees.billed > 0 ? (
                <>
                  {' '}If the fee is already set up, press Bill Students on it again to add the rest.{' '}
                  <Link href="/dashboard/fees?tab=structures" className="font-semibold text-[var(--krakye-purple)] underline">
                    Open Fee Items
                  </Link>
                </>
              ) : null}
            </p>
            <ul className="max-h-56 divide-y divide-gray-100 overflow-y-auto rounded-2xl border border-gray-100 bg-white">
              {fees.missing.map((pupil) => (
                <li key={pupil.studentId} className="px-3 py-2 text-xs font-medium text-gray-800">{pupil.name}</li>
              ))}
            </ul>
          </section>
        )}

        {fees.fees.length > 0 ? (
          <section>
            <h3 className="mb-2 text-sm font-bold text-gray-900">{nextTerm?.name} Fees Billed</h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-gray-500">
                  <th className="py-2 font-semibold">Fee</th>
                  <th className="py-2 font-semibold">Pupils</th>
                  <th className="py-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {fees.fees.map((fee) => (
                  <tr key={`${fee.name}:${fee.currency}`} className="border-b border-gray-50 last:border-0">
                    <td className="py-2 font-medium text-gray-800">{fee.name}</td>
                    <td className="py-2 text-gray-600">{fee.pupils}</td>
                    <td className="py-2 text-right text-gray-800">{formatMoney(fee.total, fee.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}
      </div>
    </Modal>
  );
}
