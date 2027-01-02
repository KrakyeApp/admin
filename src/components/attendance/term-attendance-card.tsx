'use client';

import { useEffect, useState } from 'react';
import {
  AttendanceCard,
  EMPTY_COUNTS,
  type AttendanceGroup,
} from '@/components/attendance/today-attendance-card';
import { getTermOverview, type Term, type TermOverviewResponse } from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

/** A whole term's attendance on the dashboard, shown when the term chosen isn't the current one. */
export function TermAttendanceCard({ term }: { term: Term }) {
  const [group, setGroup] = useState<AttendanceGroup>('students');
  const [attendance, setAttendance] = useState<TermOverviewResponse['stats']['attendance']>();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    getTermOverview(token, term._id)
      .then(({ stats }) => {
        if (!cancelled) setAttendance(stats.attendance);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [term._id]);

  const marks = attendance?.[group];
  // Late still came to school, as on the rest of the dashboard.
  const attended = marks ? marks.present + marks.late : 0;
  return (
    <AttendanceCard
      title="Term Attendance"
      group={group}
      onGroup={setGroup}
      ready={loaded}
      counts={
        marks
          ? { total: marks.total, present: attended, absent: marks.absent, excused: marks.excused, unmarked: 0 }
          : EMPTY_COUNTS
      }
      total={marks && marks.total > 0 ? `${Math.round((attended / marks.total) * 100)}%` : '—'}
      totalLabel="Attended"
      note={
        !marks
          ? "Could not load this term's attendance."
          : marks.total === 0
            ? 'No attendance was marked in this term.'
            : null
      }
      hideUnmarked
    />
  );
}
