/**
 * A letter grade in a table column. The letter sits at the left of a fixed-width slot, so "A",
 * "A+" and "B-" line up letter under letter, wherever the column itself is aligned.
 */
export function GradeText({ grade, className = '' }: { grade: string; className?: string }) {
  return <span className={`inline-block w-7 text-left font-semibold ${className}`}>{grade}</span>;
}
