import type { AssessmentType } from '@/lib/api-client';

/** Every subject is given one Mid-Term and one End of Term Exam per term; these are the rest. */
const EVERYDAY_TYPES: AssessmentType[] = ['class_test', 'quiz', 'assignment'];

/** The old "final_exam" type is the same exam. */
export function isExamType(type: AssessmentType): boolean {
  return type === 'exam' || type === 'final_exam';
}

/**
 * The types a new assessment can be for a class subject in a term: the everyday ones, plus the
 * Mid-Term or Exam only if that subject doesn't have one (for example, a Mid-Term a school removed).
 */
export function availableAssessmentTypes(existing: { type: AssessmentType }[]): AssessmentType[] {
  return [
    ...EVERYDAY_TYPES,
    ...(existing.some((item) => item.type === 'midterm') ? [] : (['midterm'] as const)),
    ...(existing.some((item) => isExamType(item.type)) ? [] : (['exam'] as const)),
  ];
}
