import { z } from 'zod';
import { Button, Checkbox, Field, FormError } from '@/components/ui';
import { inputDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/hooks';
import { optional, text, whole, numeric } from '@/lib/schemas';

const schema = z.object({
  course: z.string().min(1, 'Choose a course'), title: text('Title'), instructions: optional(5000), passingPercent: numeric('Pass mark', 1, 100), questionCount: whole('Questions', 1, 500), durationMinutes: whole('Time', 1, 600), maxAttempts: whole('Attempts', 1, 100),
  requiresCompletion: z.boolean(), availableFrom: z.string(), availableTo: z.string(),
}).refine((v) => !v.availableFrom || !v.availableTo || v.availableTo > v.availableFrom, { path: ['availableTo'], message: 'The closing date must be after the opening date' });

export default function ExamForm({ exam, courses, courseId, action, onSave, children }) {
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, {
    course: exam?.course?._id ?? courseId ?? '', title: exam?.title ?? '', instructions: exam?.instructions ?? '', passingPercent: exam?.passingPercent ?? 60, questionCount: exam?.questionCount ?? 10, durationMinutes: exam?.durationMinutes ?? 30, maxAttempts: exam?.maxAttempts ?? 3,
    requiresCompletion: exam?.requiresCompletion ?? false, availableFrom: inputDateTime(exam?.availableFrom), availableTo: inputDateTime(exam?.availableTo),
  });
  const iso = (v) => (v ? new Date(v).toISOString() : null);
  return (
    <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={submit((v) => onSave({ ...v, availableFrom: iso(v.availableFrom), availableTo: iso(v.availableTo) }))}>
      {!exam && <Field label="Course" as="select" placeholder="Choose a course" className="sm:col-span-2" options={courses.map((c) => ({ value: c._id, label: c.title }))} error={errors.course} {...register('course')} />}
      <Field label="Title" className="sm:col-span-2" error={errors.title} {...register('title')} /><Field label="Instructions" as="textarea" optional className="sm:col-span-2" error={errors.instructions} {...register('instructions')} />
      <Field label="Questions per attempt" type="number" min={1} hint="Picked at random from the question list" error={errors.questionCount} {...register('questionCount')} /><Field label="Time in minutes" type="number" min={1} error={errors.durationMinutes} {...register('durationMinutes')} />
      <Field label="Pass mark (%)" type="number" min={1} max={100} error={errors.passingPercent} {...register('passingPercent')} /><Field label="Maximum attempts" type="number" min={1} error={errors.maxAttempts} {...register('maxAttempts')} />
      <Field label="Opens" type="datetime-local" optional error={errors.availableFrom} {...register('availableFrom')} /><Field label="Closes" type="datetime-local" optional error={errors.availableTo} {...register('availableTo')} />
      <Checkbox className="sm:col-span-2" label="Students must complete the course first" {...register('requiresCompletion')} />
      <div className="space-y-4 sm:col-span-2"><FormError error={errors.root} /><div className="flex flex-wrap gap-2"><Button type="submit" busy={isSubmitting}>{action}</Button>{children}</div></div>
    </form>
  );
}
