// featureos:table-standard-format1@1.8.2
import { Pencil, Plus, Settings2, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ExamForm from '@/components/ExamForm';
import DataTable from '@/components/table/DataTable';
import { Badge, Button, Card, Confirm, Field, FormError, IconButton, Loaded, Modal, PageHeader, Status } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useAction, useApi, useTitle } from '@/lib/hooks';
import { STATUS } from '@/lib/labels';

let nextKey = 0;
const option = (value = '') => { nextKey += 1; return { key: nextKey, value }; };
function QuestionForm({ examId, question, onClose, onSaved }) {
  const { run, busy } = useAction();
  const [text, setText] = useState(question?.text ?? '');
  const [marks, setMarks] = useState(question?.marks ?? 1);
  const [opts, setOpts] = useState(() => (question?.options ?? ['', '', '', '']).map(option));
  const [correct, setCorrect] = useState(() => (question ? question.correctIndex : null));
  const [error, setError] = useState(null);
  const remove = (i) => { setOpts(opts.filter((_, n) => n !== i)); setCorrect(correct === i ? null : correct > i ? correct - 1 : correct); };
  const save = async (e) => {
    e.preventDefault();
    if (correct === null) { setError(new Error('Select the correct option')); return; }
    const body = { text, marks: Number(marks), options: opts.map((o) => o.value), correctIndex: correct };
    const r = await run(() => (question ? api.put(`/admin/questions/${question._id}`, body) : api.post(`/admin/exams/${examId}/questions`, body)));
    if (r.ok) { onSaved(); onClose(); } else setError(r.error);
  };
  return (
    <Modal wide title={question ? 'Edit question' : 'Add question'} onClose={onClose}><form className="space-y-4" onSubmit={save}>
      <Field label="Question" as="textarea" rows={3} required maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      <fieldset><legend className="ui-legend mb-2 text-sm font-semibold">Options. Select the correct one.</legend><div className="space-y-2">{opts.map((o, i) => (
        <div key={o.key} className="flex items-center gap-2"><input type="radio" name="correct" aria-label={`Option ${i + 1} is correct`} checked={correct === i} onChange={() => { setCorrect(i); setError(null); }} className="size-5 accent-primary" /><input aria-label={`Option ${i + 1}`} required maxLength={500} value={o.value} onChange={(e) => setOpts(opts.map((x) => (x.key === o.key ? { ...x, value: e.target.value } : x)))} className="ui-input h-11 min-w-0 flex-1 rounded-md border border-field bg-surface px-3" />{opts.length > 2 && <IconButton label={`Remove option ${i + 1}`} icon={Trash2} onClick={() => remove(i)} />}</div>
      ))}</div>{opts.length < 6 && <Button size="sm" variant="ghost" icon={Plus} className="mt-2" onClick={() => setOpts([...opts, option()])}>Add option</Button>}</fieldset>
      <Field label="Marks" type="number" min={1} max={100} required className="max-w-32" value={marks} onChange={(e) => setMarks(e.target.value)} /><FormError error={error} />
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>{question ? 'Save question' : 'Add question'}</Button></div>
    </form></Modal>
  );
}
export default function ExamDetail() {
  const { id } = useParams();
  const query = useApi(`/admin/exams/${id}`);
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { run, busy } = useAction();
  const [dialog, setDialog] = useState(null);
  const manage = can('exams.manage');
  const table = useRef(null);
  const refresh = () => { query.reload(); table.current?.reload(); };
  useTitle(query.data?.exam.title);
  return <Loaded query={query}>{({ exam, questions }) => {
    const missing = exam.questionCount - questions.length;
    return (
      <>
        <PageHeader title={exam.title} text={exam.course?.title} back={{ to: '/admin/exams', label: 'Exams' }}><Status of={STATUS.course} value={exam.isPublished ? 'published' : 'draft'} />
          {manage && <Button variant={exam.isPublished ? 'secondary' : 'primary'} disabled={!exam.isPublished && missing > 0} busy={busy === 'publish'} onClick={async () => { if ((await run(() => api.put(`/admin/exams/${id}`, { isPublished: !exam.isPublished }), { name: 'publish', success: exam.isPublished ? 'Exam hidden from students' : 'Exam published' })).ok) query.reload(); }}>{exam.isPublished ? 'Unpublish' : 'Publish'}</Button>}</PageHeader>
        {!exam.isPublished && missing > 0 && <p className="mb-6 rounded-lg bg-warn-soft p-4">Add {missing} more {missing === 1 ? 'question' : 'questions'} before you can publish. Each attempt uses {exam.questionCount}.</p>}
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <DataTable title="Questions" name="Questions" titleAction={manage && <Button size="sm" icon={Plus} onClick={() => setDialog({ type: 'question' })}>Add question</Button>} ref={table} url={`/admin/exams/${id}/questions`} source="admin-exam-questions" params={{ exam: id }} empty={{ title: 'No questions yet' }}
            columns={[
              { key: 'text', label: 'Question', locked: true, fill: true, cell: (q) => <><p className="min-w-40 font-semibold break-words">{q.text}</p><ul className="mt-2 space-y-1">{q.options.map((o, n) => <li key={n} className="flex items-center gap-2">{o}{n === q.correctIndex && <Badge tone="good">Correct</Badge>}</li>)}</ul></> },
              { key: 'answer', label: 'Correct answer', hidden: true, value: (q) => q.options[q.correctIndex] }, { key: 'marks', label: 'Marks', type: 'number' }, { key: 'createdAt', label: 'Added', type: 'date', hidden: true },
            ]}
            rowActions={manage ? [{ key: 'edit', label: 'Edit question', icon: Pencil, onSelect: (q) => setDialog({ type: 'question', q }) }, { key: 'delete', label: 'Delete question', icon: Trash2, danger: true, onSelect: (q) => setDialog({ type: 'removeQuestion', q }) }] : []} />
          {manage && <Card icon={Settings2} title="Exam settings"><ExamForm key={exam.updatedAt} exam={exam} action="Save settings" onSave={async (v) => { toast.success((await api.put(`/admin/exams/${id}`, v)).message); query.reload(); }}><Button variant="danger" onClick={() => setDialog({ type: 'remove' })}>Delete exam</Button></ExamForm></Card>}
        </div>
        {dialog?.type === 'question' && <QuestionForm examId={id} question={dialog.q} onClose={() => setDialog(null)} onSaved={refresh} />}
        {dialog?.type === 'removeQuestion' && <Confirm danger title="Delete this question?" text={dialog.q.text} action="Delete question" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { const r = await run(() => api.delete(`/admin/questions/${dialog.q._id}`)); if (r.ok) refresh(); return r.ok; }} />}
        {dialog?.type === 'remove' && <Confirm danger title={`Delete ${exam.title}?`} text="Students can no longer take it. Past results are kept." action="Delete exam" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { const r = await run(() => api.delete(`/admin/exams/${id}`)); if (r.ok) navigate('/admin/exams'); return false; }} />}
      </>
    );
  }}</Loaded>;
}
