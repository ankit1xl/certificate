import { Checklist, Compare, Figure, InfoPage, Note, Prose, Section, Split } from '@/components/site/info';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

const HEAD = ['Student Name', 'Email', 'Phone', 'Course', 'Certificate Type'];
const SHEET = [
  ['Student 1', 'student1@example.com', '', 'COURSE-01', 'Completion', 'Ready'],
  ['Student 1', 'student1@example.com', '', 'COURSE-01', 'Expert', 'Ready'],
  ['Student 2', 'student2@example', '', 'COURSE-01', 'Completion', 'Email is not valid'],
  ['Student 3', 'student3@example.com', '', 'COURSE-02', 'Attendance', 'Ready'],
];
/** Wider than a phone, so it scrolls in its own frame, which must then be reachable with the keyboard. */
const Sheet = () => (
  <div role="region" aria-label="Sample spreadsheet with the result of the check" tabIndex={0} className="overflow-x-auto rounded-lg border border-line bg-surface">
    <table className="w-full min-w-[46rem] text-left text-sm">
      <thead className="bg-sunken"><tr>{[...HEAD, 'Result of the check'].map((h) => <th key={h} scope="col" className="border-line px-3 py-2.5 font-semibold not-first:border-l">{h}</th>)}</tr></thead>
      <tbody>{SHEET.map((row, i) => <tr key={i} className="border-t border-line">{row.map((v, col) => <td key={col} className={`border-line px-3 py-2.5 not-first:border-l ${col < 5 ? '' : v === 'Ready' ? 'font-semibold text-good' : 'font-semibold text-bad'}`}>{v || <span className="text-muted">empty</span>}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

export default function PartnersBulkCertificates() {
  const { site } = useSite();
  return (
    <InfoPage path="/partners/bulk-certificates" phrase="whole batch" related={['/partners/guide', '/partners/fees', '/certificates', '/help/partners']}
      actions={<><Button to="/partners/register">Register as a partner</Button><Button to="/partners/guide" variant="secondary">First batch guide</Button></>}>
      <Section id="sheet" title="One row, one student, one certificate" phrase="one certificate">
        <p>The first sheet of your file is a plain list. A student who should earn two certificates has two rows.</p>
        <Figure caption="The last column is not part of your file. It shows what the check would say about each row."><Sheet /></Figure>
      </Section>
      <Section id="columns" title="The five columns" phrase="five columns">
        <Compare caption="Columns of the student spreadsheet" columns={['Column', 'What to enter', 'Rules']} rows={[
          ['Student Name', 'The name as it should be printed', '2 to 120 characters'],
          ['Email', 'A personal address of the student', 'One address for one person. It becomes the sign-in'],
          ['Phone', 'Optional, but the column must be there', '7 to 20 characters: digits, spaces, brackets, dashes and a leading +'],
          ['Course', 'The course code or the exact title', 'Only courses that are open to you. The template lists them on its second sheet'],
          ['Certificate Type', 'Attendance, Completion or Expert', 'Must be a type the course offers'],
        ]} />
        <Prose>
          <p>Headings go in the first row. Their order and capital letters do not matter, empty rows are skipped and further columns are ignored. Names in Devanagari, Gujarati, Bengali, Gurmukhi, Tamil, Telugu, Kannada and Malayalam script can be printed too.</p>
        </Prose>
      </Section>
      <Section id="checks" title="What is checked in every row" phrase="every row" tone="sheet">
        <Split figure={<Note tone="good" title="Problems do not stop the batch">Rows that are ready can be imported straight away. The others can be downloaded as an Excel file that gives the reason next to each row. Correct them in that file and upload it again; its extra columns are ignored.</Note>}>
          <Checklist items={['Name, email, phone and certificate type follow the rules above.', 'The course is published and open to your organization.', 'The same student, course and type appear only once in the file.', 'The same email is not used with two different names.', 'The student is not enrolled in this course by someone else.', 'The student does not already have this certificate type in the course.', 'The email does not belong to a staff, partner or closed account.']} />
        </Split>
      </Section>
      <Section id="limits" title="Limits of one file" phrase="Limits">
        <Compare caption="Limits for one upload" columns={['Limit', 'Value']} rows={[
          ['File types', 'Excel (.xlsx, .xls) or CSV (.csv)'],
          ['File size', site.maxUploadMb ? `${site.maxUploadMb} MB` : 'Shown when you choose a file that is too large'],
          ['Rows', site.maxImportRows ? `${new Intl.NumberFormat('en-IN').format(site.maxImportRows)} for each file` : 'A file with too many rows is refused, and the message names the limit'],
          ['Sheets', 'Only the first sheet is read'],
          ['Repeats', 'A file that was already imported is refused'],
        ]} />
        <p>For more students, split the list. Each file becomes its own order.</p>
      </Section>
      <Section id="registered" title="When a student is already known" phrase="already known">
        <p>If the email address already has a student account, the course is added to it and no second account is made. The name in that account stays as it is and is the one printed on certificates. The preview tells you when it differs from your file, so you can <TextLink to="/contact">have it corrected</TextLink> before a certificate is issued.</p>
      </Section>
    </InfoPage>
  );
}
