import { useState } from 'react';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';

/** Records how many sessions a student attended. */
export default function AttendanceInput({ enrollment: e, onSaved }) {
  const total = e.course.eligibility?.attendance.totalSessions ?? 0;
  const [value, setValue] = useState(String(e.sessionsAttended));
  const { run, busy } = useAction();
  if (!total) return <span className="text-sm text-muted">No sessions set</span>;
  if (!['active', 'completed'].includes(e.status)) return `${e.attendancePercent}%`;
  const changed = value !== '' && Number(value) !== e.sessionsAttended;
  return (
    <form className="flex items-center gap-2" onSubmit={async (ev) => { ev.preventDefault(); if ((await run(() => api.put(`/admin/enrollments/${e._id}`, { sessionsAttended: Number(value) }))).ok) onSaved(); }}>
      <input type="number" min={0} max={total} value={value} aria-label={`Sessions attended by ${e.student?.name ?? 'student'} out of ${total}`} onChange={(ev) => setValue(ev.target.value)} className="ui-input h-9 w-18 rounded-md border border-field bg-surface px-2 tabular-nums" /><span className="whitespace-nowrap text-muted">of {total}</span>
      {changed && <Button size="sm" type="submit" busy={busy}>Save</Button>}
    </form>
  );
}
