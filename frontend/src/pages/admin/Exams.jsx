// featureos:table-standard-format1@1.8.2
import { Eye, EyeOff, ListChecks, Plus, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ExamForm from '@/components/ExamForm';
import DataTable from '@/components/table/DataTable';
import { Button, Loaded, Modal, PageHeader, Tabs, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useApi, useTitle } from '@/lib/hooks';
import { options, STATUS } from '@/lib/labels';

const publish = (isPublished) => (e) => api.put(`/admin/exams/${e._id}`, { isPublished });
function ExamList({ courses }) {
  const table = useRef(null);
  const navigate = useNavigate();
  const { can } = useAuth();
  return <DataTable ref={table} source="admin-exams" name="Exams" url="/admin/exams" empty={{ title: 'No exams yet', text: 'Add an exam, write its questions, then publish it.' }}
    quickFilters={[{ name: 'course', label: 'Course', link: true, options: (courses.data ?? []).map((c) => ({ value: c._id, label: c.title })) }]}
    columns={[
      { key: 'title', label: 'Exam', locked: true, pinned: true, fill: true, cell: (e) => <Two a={e.title} b={e.course?.title} to={`/admin/exams/${e._id}`} /> }, { key: 'course', label: 'Course', hidden: true, value: (e) => e.course?.title }, { key: 'questionsAdded', label: 'Questions added', type: 'number' }, { key: 'questionCount', label: 'Questions used', type: 'number' },
      { key: 'durationMinutes', label: 'Time (minutes)', type: 'number' }, { key: 'passingPercent', label: 'Pass mark', type: 'percent' }, { key: 'maxAttempts', label: 'Attempts allowed', type: 'number' }, { key: 'availableFrom', label: 'Opens', type: 'date', hidden: true }, { key: 'availableTo', label: 'Closes', type: 'date', hidden: true },
      { key: 'status', label: 'Status', status: STATUS.course, value: (e) => (e.isPublished ? 'published' : 'draft') }, { key: 'createdAt', label: 'Added', type: 'date', hidden: true },
    ]}
    rowActions={[{ key: 'open', label: 'Open exam', icon: Eye, onSelect: (e) => navigate(`/admin/exams/${e._id}`) }, { key: 'results', label: 'See results', icon: ListChecks, onSelect: (e) => navigate(`/admin/exams?tab=results&exam=${e._id}`) }]}
    bulkActions={can('exams.manage') ? [
      { key: 'on', label: 'Publish', icon: Eye, text: 'Students can take them. An exam without enough questions stays a draft.', skip: (e) => e.isPublished && 'already published', run: publish(true) },
      { key: 'off', label: 'Unpublish', icon: EyeOff, text: 'They are hidden from students until you publish them again.', skip: (e) => !e.isPublished && 'already a draft', run: publish(false) },
    ] : []} />;
}
function ResultList() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const exams = useApi('/admin/exams', { limit: 100 });
  return <DataTable source="admin-exam-results" name="Exam results" url="/admin/exams/results" empty={{ title: 'No results yet', text: 'A result appears when a student finishes an exam.' }}
    quickFilters={[{ name: 'exam', label: 'Exam', link: true, options: (exams.data ?? []).map((e) => ({ value: e._id, label: e.title })) }, { name: 'passed', label: 'Result', link: true, options: options(STATUS.result) }, { name: 'from', label: 'Finished from', type: 'date', link: true }, { name: 'to', label: 'Finished to', type: 'date', link: true }]}
    rowName={(r) => `${r.student?.name ?? 'student'}, attempt ${r.attemptNumber}`}
    columns={[
      { key: 'student', label: 'Student', locked: true, pinned: true, fill: true, value: (r) => r.student?.name, cell: (r) => <Two a={r.student?.name ?? 'Deleted student'} b={r.student?.email} /> }, { key: 'email', label: 'Email', hidden: true, value: (r) => r.student?.email }, { key: 'exam', label: 'Exam', value: (r) => r.exam?.title }, { key: 'attemptNumber', label: 'Attempt', type: 'number' },
      { key: 'submittedAt', label: 'Finished', type: 'datetime' }, { key: 'score', label: 'Marks', type: 'number', hidden: true }, { key: 'totalMarks', label: 'Total marks', type: 'number', hidden: true }, { key: 'percentage', label: 'Score', type: 'percent' }, { key: 'passingPercent', label: 'Pass mark', type: 'percent', hidden: true },
      { key: 'passed', label: 'Result', type: 'boolean', status: STATUS.result }, { key: 'status', label: 'Submitted by', hidden: true },
    ]}
    rowActions={[{ key: 'student', label: 'View student', icon: UserRound, show: (r) => can('students.view') && r.student, onSelect: (r) => navigate(`/admin/students/${r.student._id}`) }, { key: 'exam', label: 'Open exam', icon: Eye, show: (r) => r.exam, onSelect: (r) => navigate(`/admin/exams/${r.exam._id}`) }]} />;
}
export default function Exams() {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'exams';
  const courses = useApi(can('courses.view') ? '/admin/courses' : null, { limit: 100 });
  const [adding, setAdding] = useState(false);
  useTitle('Exams');
  return (
    <><PageHeader title="Exams" text="Exams for your courses, and their results.">{can('exams.manage') && can('courses.view') && <Button icon={Plus} onClick={() => setAdding(true)}>Add exam</Button>}</PageHeader>
      <Tabs label="Exam sections" value={tab} onChange={(v) => setParams(v === 'exams' ? {} : { tab: v })} tabs={[{ value: 'exams', label: 'Exams' }, { value: 'results', label: 'Results' }]} />
      {tab === 'results' ? <ResultList /> : <ExamList courses={courses} />}
      {adding && <Modal wide title="Add exam" onClose={() => setAdding(false)}><Loaded query={courses} rows={2}>{(list) => <ExamForm courses={list} courseId={params.get('course') ?? ''} action="Add exam" onSave={async (v) => { const r = await api.post('/admin/exams', v); toast.success(r.message); navigate(`/admin/exams/${r.data._id}`); }} />}</Loaded></Modal>}</>
  );
}
