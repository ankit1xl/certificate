import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { Button, Field, IconButton } from '@/components/ui';

const MOST = 5;
const blank = () => ({ text: '', options: [{ value: '' }, { value: '' }, { value: '' }], correct: null });

function Options({ control, register, setValue, name, number, error }) {
  const list = useFieldArray({ control, name: `${name}.options`, keyName: 'key' });
  const correct = useWatch({ control, name: `${name}.correct` });
  const choose = (n) => setValue(`${name}.correct`, n, { shouldDirty: true, shouldValidate: Boolean(error) });
  const remove = (n) => { list.remove(n); choose(correct === n ? null : correct > n ? correct - 1 : correct); };
  const message = error?.correct?.message ?? error?.options?.message ?? error?.options?.root?.message ?? error?.options?.find?.(Boolean)?.value?.message;
  return (
    <fieldset className="min-w-0"><legend className="ui-legend mb-2 text-sm font-semibold">Answers. Select the right one.</legend>
      <div className="space-y-2">{list.fields.map((o, n) => (
        <div key={o.key} className="flex items-center gap-2">
          <input type="radio" name={`${name}.correct`} aria-label={`Question ${number}: answer ${n + 1} is right`} checked={correct === n} onChange={() => choose(n)} className="size-5 shrink-0 accent-primary" />
          <input aria-label={`Question ${number}: answer ${n + 1}`} aria-invalid={error?.options?.[n]?.value ? true : undefined} maxLength={300} {...register(`${name}.options.${n}.value`)} className="ui-input h-11 min-w-0 flex-1 rounded-md border border-field bg-surface px-3 aria-invalid:border-bad" />
          {list.fields.length > 2 && <IconButton label={`Question ${number}: remove answer ${n + 1}`} icon={Trash2} onClick={() => remove(n)} />}
        </div>
      ))}</div>
      {message && <p role="alert" className="mt-1.5 text-sm text-bad">{message}</p>}
      {list.fields.length < 6 && <Button size="sm" variant="ghost" icon={Plus} className="mt-2" onClick={() => list.append({ value: '' })}>Add answer</Button>}
    </fieldset>
  );
}

/** The questions of one lesson, inside the course form. */
export default function QuizFields({ control, register, setValue, name, errors }) {
  const list = useFieldArray({ control, name, keyName: 'key' });
  return (
    <div className="space-y-3">
      <div><h3 className="text-sm font-semibold">Quiz <span className="font-normal text-muted">(optional)</span></h3><p className="text-sm text-muted">{list.fields.length ? 'Students must answer every question correctly to finish this lesson. After a wrong try they wait one minute.' : 'Two or three questions are enough to see whether the lesson was understood.'}</p></div>
      {list.fields.map((q, n) => (
        <div key={q.key} role="group" aria-label={`Question ${n + 1}`} className="space-y-3 rounded-md border border-line p-4">
          <div className="flex items-center justify-between"><span className="font-semibold">Question {n + 1}</span><span className="flex"><IconButton label={`Move question ${n + 1} up`} icon={ArrowUp} disabled={!n} onClick={() => list.move(n, n - 1)} /><IconButton label={`Move question ${n + 1} down`} icon={ArrowDown} disabled={n === list.fields.length - 1} onClick={() => list.move(n, n + 1)} /><IconButton label={`Remove question ${n + 1}`} icon={Trash2} onClick={() => list.remove(n)} /></span></div>
          <Field label="Question" error={errors?.[n]?.text} maxLength={500} {...register(`${name}.${n}.text`)} />
          <Options control={control} register={register} setValue={setValue} name={`${name}.${n}`} number={n + 1} error={errors?.[n]} />
        </div>
      ))}
      {list.fields.length < MOST && <Button size="sm" variant="secondary" icon={Plus} onClick={() => list.append(blank())}>Add question</Button>}
    </div>
  );
}
