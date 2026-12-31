// featureos:table-standard-format1@1.8.2
import DataTable from '@/components/table/DataTable';
import { Button, PageHeader, Two } from '@/components/ui';
import { useTitle } from '@/lib/hooks';
import { STATUS } from '@/lib/labels';

export default function Results() {
  useTitle('Results');
  return <><PageHeader title="Results" /><DataTable source="student-results" name="Results" url="/students/results" empty={{ title: 'No results yet', text: 'Your score appears here as soon as you finish an exam.', action: <Button variant="secondary" to="/student/exams">See exams</Button> }}
    rowName={(r) => `${r.exam?.title}, attempt ${r.attemptNumber}`}
    columns={[
      { key: 'exam', label: 'Exam', locked: true, pinned: true, fill: true, value: (r) => r.exam?.title, cell: (r) => <Two a={r.exam?.title} b={r.exam?.course?.title} /> }, { key: 'course', label: 'Course', hidden: true, value: (r) => r.exam?.course?.title }, { key: 'attemptNumber', label: 'Attempt', type: 'number' }, { key: 'submittedAt', label: 'Finished', type: 'datetime' },
      { key: 'score', label: 'Marks', type: 'number', cell: (r) => `${r.score} / ${r.totalMarks}` }, { key: 'totalMarks', label: 'Total marks', type: 'number', hidden: true }, { key: 'percentage', label: 'Score', type: 'percent' }, { key: 'passingPercent', label: 'Pass mark', type: 'percent', hidden: true }, { key: 'passed', label: 'Result', type: 'boolean', status: STATUS.result }, { key: 'status', label: 'Submitted by', hidden: true },
    ]} /></>;
}
