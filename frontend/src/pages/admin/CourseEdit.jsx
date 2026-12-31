// featureos:table-standard-format1@1.8.2
import { ArrowDown, ArrowUp, Award, BookOpen, Eye, Globe, Library, ListChecks, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import AttendanceInput from '@/components/AttendanceInput';
import QuizFields from '@/components/courses/QuizFields';
import VideoCheck from '@/components/courses/VideoCheck';
import DataTable from '@/components/table/DataTable';
import { Button, Card, Checkbox, Confirm, Field, FormError, IconButton, Loaded, PageHeader, Tabs, TextLink, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useAction, useApi, useTitle, useZodForm } from '@/lib/hooks';
import { CERT_TYPE, LEVEL, options, STATUS } from '@/lib/labels';
import { numeric, optional, text, whole } from '@/lib/schemas';

const isUrl = (v) => { try { return ['http:', 'https:'].includes(new URL(v).protocol); } catch { return false; } };
const question = z.object({ _id: z.string().optional(), text: text('Question', 500), options: z.array(z.object({ value: text('Every answer', 300) })), correct: z.number({ error: 'Select the right answer' }) }).superRefine((q, ctx) => {
  if (new Set(q.options.map((o) => o.value.toLowerCase())).size < q.options.length) ctx.addIssue({ code: 'custom', path: ['correct'], message: 'Every answer must be different' });
});
const material = z.object({ _id: z.string().optional(), title: text('Title'), type: z.enum(['link', 'video', 'text']), url: z.string(), body: z.string().max(20000), durationSeconds: z.number().nullable(), quiz: z.array(question) }).superRefine((m, ctx) => {
  if (m.type === 'text' ? !m.body.trim() : !isUrl(m.url)) ctx.addIssue({ code: 'custom', path: [m.type === 'text' ? 'body' : 'url'], message: m.type === 'text' ? 'Text is required' : 'Enter a full link starting with https://' });
});
const schema = z.object({
  title: text('Title'), code: text('Code', 30).regex(/^[\w-]+$/, 'Use letters, numbers and dashes only'), summary: optional(300), description: optional(10000), level: z.string(), durationHours: numeric('Duration', 0, 10000),
  certificateTypes: z.array(z.string()), totalSessions: whole('Sessions', 0, 1000), thresholdPercent: numeric('Attendance', 0, 100), requiredProgressPercent: numeric('Lessons', 0, 100), minAttendancePercent: numeric('Attendance', 0, 100), expertExam: z.string().optional(),
  partnerAccess: z.string(), assignedPartners: z.array(z.string()), isPublished: z.boolean(), learning: z.object({ trackVideos: z.boolean(), inOrder: z.boolean(), readingTime: z.boolean() }), materials: z.array(material),
}).refine((v) => !v.certificateTypes.includes('attendance') || v.totalSessions > 0, { path: ['totalSessions'], message: 'Attendance certificates need at least 1 session' });

const LEARNING = [
  ['trackVideos', 'Videos must be watched', 'At least 90% of a YouTube or Vimeo video must really be played, then the lesson finishes by itself. Skipping ahead does not count.'],
  ['inOrder', 'Lessons in order', 'The next lesson opens when the one before it is finished.'],
  ['readingTime', 'Minimum reading time', 'Text lessons can be marked as done after the time it takes to read them, from 15 seconds up to 10 minutes. A quiz replaces it.'],
];
const toQuestion = (q) => ({ _id: q._id, text: q.text, options: q.options.map((value) => ({ value })), correct: q.correctIndex });
const toForm = (c) => ({
  title: c?.title ?? '', code: c?.code ?? '', summary: c?.summary ?? '', description: c?.description ?? '', level: c?.level ?? 'beginner', durationHours: c?.durationHours ?? 0, certificateTypes: c?.certificateTypes ?? ['completion'],
  totalSessions: c?.eligibility.attendance.totalSessions ?? 0, thresholdPercent: c?.eligibility.attendance.thresholdPercent ?? 75, requiredProgressPercent: c?.eligibility.completion.requiredProgressPercent ?? 100, minAttendancePercent: c?.eligibility.completion.minAttendancePercent ?? 0, expertExam: c?.eligibility.expert?.exam ?? '',
  partnerAccess: c?.partnerAccess ?? 'all', assignedPartners: c?.assignedPartners ?? [], isPublished: c?.isPublished ?? false,
  learning: Object.fromEntries(LEARNING.map(([key]) => [key, c ? Boolean(c.learning?.[key]) : true])), // a new course starts with all of them
  materials: (c?.materials ?? []).map((m) => ({ _id: m._id, title: m.title, type: m.type, url: m.url ?? '', body: m.body ?? '', durationSeconds: m.durationSeconds ?? null, quiz: (m.quiz ?? []).map(toQuestion) })),
});
const toApi = ({ totalSessions, thresholdPercent, requiredProgressPercent, minAttendancePercent, expertExam, materials, ...v }) => ({
  ...v, materials: materials.map(({ url, body, durationSeconds, quiz, ...m }) => ({
    ...m, ...(m.type === 'text' ? { body } : { url }), ...(m.type === 'video' && durationSeconds ? { durationSeconds } : {}),
    quiz: quiz.map(({ options: list, correct, ...q }) => ({ ...q, options: list.map((o) => o.value), correctIndex: correct })),
  })),
  eligibility: { attendance: { totalSessions, thresholdPercent }, completion: { requiredProgressPercent, minAttendancePercent }, expert: { exam: expertExam || null } },
});

function Editor({ course, exams = [], reload }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { can } = useAuth();
  const partners = useApi(can('partners.view') ? '/admin/partners' : null, { status: 'active', limit: 100 });
  const { register, control, setValue, submit, formState: { errors, isSubmitting } } = useZodForm(schema, toForm(course));
  const list = useFieldArray({ control, name: 'materials', keyName: 'key' });
  const [types, access, materials] = useWatch({ control, name: ['certificateTypes', 'partnerAccess', 'materials'] });
  const save = submit(async (v) => {
    const r = course ? await api.put(`/admin/courses/${course._id}`, toApi(v)) : await api.post('/admin/courses', toApi(v));
    toast.success(r.message);
    if (course) reload(); else navigate(`/admin/courses/${r.data._id}`, { replace: true });
  });
  return (
    <form noValidate onSubmit={save} className="space-y-6">
      <Card icon={BookOpen} title="Basics"><div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" hint="Printed on certificates" error={errors.title} {...register('title')} /><Field label="Code" hint="Partners can use this in their spreadsheet" error={errors.code} {...register('code')} />
        <Field label="Level" as="select" options={options(LEVEL)} {...register('level')} /><Field label="Duration in hours" type="number" min={0} step="any" error={errors.durationHours} {...register('durationHours')} />
        <Field label="Short summary" optional className="sm:col-span-2" error={errors.summary} {...register('summary')} /><Field label="Description" as="textarea" optional className="sm:col-span-2" error={errors.description} {...register('description')} />
      </div></Card>
      <Card icon={Library} title="Lessons">
        <ol className="space-y-4">{list.fields.map((f, i) => {
          const type = materials[i]?.type; const e = errors.materials?.[i];
          return <li key={f.key} className="rounded-md border border-line p-4">
            <div className="mb-3 flex items-center justify-between"><span className="font-semibold">Lesson {i + 1}</span><span className="flex"><IconButton label={`Move lesson ${i + 1} up`} icon={ArrowUp} disabled={!i} onClick={() => list.move(i, i - 1)} /><IconButton label={`Move lesson ${i + 1} down`} icon={ArrowDown} disabled={i === list.fields.length - 1} onClick={() => list.move(i, i + 1)} /><IconButton label={`Remove lesson ${i + 1}`} icon={Trash2} onClick={() => list.remove(i)} /></span></div>
            <div className="grid gap-4 sm:grid-cols-[1fr_10rem]"><Field label="Title" error={e?.title} {...register(`materials.${i}.title`)} /><Field label="Type" as="select" options={[{ value: 'text', label: 'Text' }, { value: 'video', label: 'Video link' }, { value: 'link', label: 'Other link' }]} {...register(`materials.${i}.type`)} />
              {type === 'text' ? <Field label="Text" as="textarea" className="sm:col-span-2" error={e?.body} {...register(`materials.${i}.body`)} /> : <Field label="Link" type="url" placeholder="https://" className="sm:col-span-2" error={e?.url} {...register(`materials.${i}.url`, { onChange: () => setValue(`materials.${i}.durationSeconds`, null) })} />}</div>
            <div className="mt-4 space-y-5">{type === 'video' && <VideoCheck link={materials[i].url} title={materials[i].title} seconds={materials[i].durationSeconds} onLength={(n) => setValue(`materials.${i}.durationSeconds`, n)} />}
              <QuizFields control={control} register={register} setValue={setValue} name={`materials.${i}.quiz`} errors={e?.quiz} /></div></li>;
        })}</ol>
        {!list.fields.length && <p className="text-muted">Add a text, a YouTube or Vimeo video, or a link for each lesson. The rules below decide when a lesson counts as finished. Without lessons, staff mark the course complete for each student.</p>}
        <Button variant="secondary" icon={Plus} className="mt-4" onClick={() => list.append({ title: '', type: 'text', url: '', body: '', durationSeconds: null, quiz: [] })}>Add lesson</Button>
      </Card>
      <Card icon={ListChecks} title="How students finish lessons">
        {LEARNING.map(([key, label, hint]) => <Checkbox key={key} label={label} hint={hint} {...register(`learning.${key}`)} />)}
        <p className="mt-2 text-sm text-muted">A quiz always counts, whatever you choose here. Lessons that students already finished stay finished when you change this.</p>
      </Card>
      <Card icon={Award} title="Certificates and requirements">
        <fieldset className="mb-5"><legend className="ui-legend text-sm font-semibold">Certificates this course offers</legend><div className="flex flex-wrap gap-x-6">{options(CERT_TYPE).map((o) => <Checkbox key={o.value} label={o.label} value={o.value} {...register('certificateTypes')} />)}</div></fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Number of sessions" type="number" min={0} hint="Used to work out attendance" error={errors.totalSessions} {...register('totalSessions')} /><Field label="Attendance certificate: minimum attendance (%)" type="number" min={0} max={100} error={errors.thresholdPercent} {...register('thresholdPercent')} />
          <Field label="Completion: lessons required (%)" type="number" min={0} max={100} error={errors.requiredProgressPercent} {...register('requiredProgressPercent')} /><Field label="Completion: minimum attendance (%)" type="number" min={0} max={100} hint="0 means attendance is not checked" error={errors.minAttendancePercent} {...register('minAttendancePercent')} />
          {types?.includes('expert') && <div className="sm:col-span-2"><Field label="Expert certificate: exam to pass" as="select" placeholder="No exam chosen" disabled={!course} options={exams.map((x) => ({ value: x._id, label: `${x.title}${x.isPublished ? '' : ' (draft)'}` }))} hint={course ? 'Expert certificates cannot be earned until an exam is chosen' : 'Save the course first, then create an exam for it'} {...register('expertExam')} />{course && <TextLink to={`/admin/exams?course=${course._id}`} className="mt-2 inline-block text-sm">Manage exams for this course</TextLink>}</div>}
        </div>
      </Card>
      <Card icon={Globe} title="Availability">
        <Checkbox label="Published" hint="Shown on the website and open to partners" {...register('isPublished')} />
        <Field label="Partners who can use this course" as="select" className="mt-3 max-w-sm" options={[{ value: 'all', label: 'All partners' }, { value: 'assigned', label: 'Only the partners I choose' }]} {...register('partnerAccess')} />
        {access === 'assigned' && (partners.data ? <fieldset className="mt-4 max-h-64 overflow-y-auto rounded-md border border-line px-4 py-2"><legend className="px-1 text-sm font-semibold">Partners</legend>{partners.data.length ? partners.data.map((p) => <Checkbox key={p._id} label={p.organizationName} value={p._id} {...register('assignedPartners')} />) : <p className="py-2 text-muted">There are no active partners yet.</p>}</fieldset> : <p className="mt-3 text-muted">{partners.error ? 'Partners could not be loaded.' : can('partners.view') ? 'Loading partners…' : 'You need access to Partners to choose them.'}</p>)}
      </Card>
      <FormError error={errors.root} />
      {can('courses.manage') && <div className="ui-save-bar sticky bottom-0 flex items-center gap-3 border-t border-line bg-bg py-3"><Button type="submit" busy={isSubmitting}>{course ? 'Save changes' : 'Create course'}</Button>{Object.keys(errors).length > 0 && !errors.root && <span className="text-sm text-bad">Some fields need attention.</span>}</div>}
    </form>
  );
}
function Enrolled({ courseId }) {
  const table = useRef(null);
  const navigate = useNavigate();
  return <DataTable ref={table} source="admin-enrollments" name="Enrolled students" url="/admin/enrollments" params={{ course: courseId }} empty={{ title: 'Nobody is enrolled yet' }}
    quickFilters={[{ name: 'status', label: 'Status', link: true, options: options(STATUS.enrollment) }]}
    columns={[
      { key: 'student', label: 'Student', locked: true, pinned: true, fill: true, value: (e) => e.student?.name, cell: (e) => <Two a={e.student?.name ?? 'Deleted student'} b={e.student?.email} to={e.student ? `/admin/students/${e.student._id}` : undefined} /> }, { key: 'email', label: 'Email', hidden: true, value: (e) => e.student?.email }, { key: 'partner', label: 'Partner', width: '11rem', value: (e) => e.partner?.organizationName },
      { key: 'certificateTypes', label: 'Certificates', options: options(CERT_TYPE), hidden: true, value: (e) => e.entitlements.map((x) => x.certificateType) }, { key: 'progressPercent', label: 'Progress', type: 'percent' }, { key: 'sessionsAttended', label: 'Sessions attended', type: 'number', align: 'left', cell: (e) => <AttendanceInput key={e.sessionsAttended} enrollment={e} onSaved={() => table.current.reload()} /> },
      { key: 'attendancePercent', label: 'Attendance', type: 'percent', hidden: true }, { key: 'createdAt', label: 'Enrolled', type: 'date', hidden: true }, { key: 'completedAt', label: 'Completed on', type: 'date', hidden: true }, { key: 'status', label: 'Status', status: STATUS.enrollment },
    ]}
    rowActions={[{ key: 'view', label: 'View student', icon: Eye, show: (e) => e.student, onSelect: (e) => navigate(`/admin/students/${e.student._id}`) }]} />;
}
export default function CourseEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const query = useApi(isNew ? null : `/admin/courses/${id}`);
  const { can } = useAuth();
  const { run, busy } = useAction();
  const [archiving, setArchiving] = useState(false);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'details';
  useTitle(isNew ? 'Add course' : query.data?.course.title);
  const back = { to: '/admin/courses', label: 'Courses' };
  if (isNew && !can('courses.manage')) return <PageHeader title="Add course" back={back} text="Your role cannot add courses. Ask an administrator if you need it." />;
  if (isNew) return <><PageHeader title="Add course" back={back} text="Course details, lessons and certificate requirements." /><Editor /></>;
  return <Loaded query={query}>{({ course, exams }) => (
    <>
      <PageHeader title={course.title} text={course.code} back={back}>{can('courses.manage') && (course.archivedAt ? <Button variant="secondary" busy={busy} onClick={async () => { if ((await run(() => api.post(`/admin/courses/${id}/restore`))).ok) query.reload(); }}>Restore course</Button> : <Button variant="danger" onClick={() => setArchiving(true)}>Archive course</Button>)}</PageHeader>
      {can('students.view') && <Tabs label="Course sections" value={tab} onChange={(v) => setParams(v === 'details' ? {} : { tab: v })} tabs={[{ value: 'details', label: 'Details' }, { value: 'students', label: 'Students & attendance' }]} />}
      {tab === 'students' ? <Enrolled courseId={id} /> : <Editor key={course.updatedAt} course={course} exams={exams} reload={query.reload} />}
      {archiving && <Confirm danger title={`Archive ${course.title}?`} text="It disappears from the website and partners can no longer add students. Current students keep access, and you can restore it later." action="Archive course" busy={busy} onClose={() => setArchiving(false)} onConfirm={async () => { const r = await run(() => api.delete(`/admin/courses/${id}`)); if (r.ok) query.reload(); return r.ok; }} />}
    </>
  )}</Loaded>;
}
