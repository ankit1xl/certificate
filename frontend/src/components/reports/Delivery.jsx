/* featureos:scheduled-reports-module@1.0.8 */
import { Checkbox, Field } from '@/components/ui';
import { MailState } from './Dialogs';

/** Step 4. The name sits directly above the subject; the subject line shown is the server's own. */
export default function Delivery({ report, set, limits, mail, preview, errors, formatNote }) {
  const { data } = preview;
  return (
    <div className="space-y-6">
      <div id="field-name" tabIndex={-1} className="scroll-mt-24"><Field label="Report name" value={report.name} maxLength={limits.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} hint="People see this at the top of the email and in the file names." /></div>
      <div id="field-subject" tabIndex={-1} className="scroll-mt-24">
        <Field label="Email subject" optional value={report.subject} maxLength={limits.subject} onChange={(e) => set({ subject: e.target.value })} error={errors.subject} placeholder={report.name} hint={`Leave it empty to use the report name. The date and the time are added for you, so every email is easy to find. ${report.subject.length}/${limits.subject}`} />
        {data && <p className="mt-2 rounded-md bg-sunken p-3 text-sm" aria-live="polite"><span className="block text-muted">People will see</span><span className="break-words">{data.base}<span className="font-semibold text-primary">{data.added}</span></span></p>}
      </div>
      <Field label="Message" as="textarea" rows={3} optional value={report.note} maxLength={limits.note} onChange={(e) => set({ note: e.target.value })} error={errors.note} hint={`Shown at the top of the email, with your name. ${report.note.length}/${limits.note}`} />
      <fieldset id="field-formats" tabIndex={-1} className="scroll-mt-24" aria-describedby={errors.formats ? 'formats-error' : undefined}>
        <legend className="ui-legend text-sm font-semibold">Files attached to the email</legend>
        <Checkbox label="PDF" hint="A summary and the parts you chose. Easy to read and print." checked={report.formats.pdf} onChange={(e) => set({ formats: { ...report.formats, pdf: e.target.checked } })} />
        <Checkbox label="Excel workbook" hint="A Summary sheet, one sheet for each part, and the extra sheets you chose." checked={report.formats.xlsx} onChange={(e) => set({ formats: { ...report.formats, xlsx: e.target.checked } })} />
        {errors.formats && <p id="formats-error" className="mt-1 text-sm text-bad">{errors.formats}</p>}
        {formatNote && <p role="status" className="mt-2 rounded-md bg-primary-soft p-3 text-sm text-primary">{formatNote}</p>}
      </fieldset>
      <Checkbox label="Do not send when nothing happened" hint="No email goes out if every part is empty. It still shows in Sent history, with the reason." checked={report.skipWhenEmpty} onChange={(e) => set({ skipWhenEmpty: e.target.checked })} />
      <MailState mail={mail} />
    </div>
  );
}
