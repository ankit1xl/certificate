import { ArrowRight, FileCheck, IdCard, UserMinus } from 'lucide-react';
import { Checklist, Compare, Facts, Figure, InfoPage, Note, Section, Split } from '@/components/site/info';
import { Button, TextLink } from '@/components/ui';

const PATHS = [
  ['#train', 'We train our own people', 'Enroll staff in courses, see who has finished and keep the proof.'],
  ['#check', 'We check other people’s certificates', 'Confirm what applicants, contractors or suppliers hand in.'],
];
const ROWS = [['Employee 1', '100%', 'Completed'], ['Employee 2', '60%', 'In progress'], ['Employee 3', '0%', 'In progress']];
const Staff = () => <table aria-hidden className="w-full rounded-xl bg-surface text-left text-sm"><thead><tr className="text-muted">{['Name', 'Progress', 'Status'].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr></thead><tbody>{ROWS.map((r) => <tr key={r[0]} className="border-t border-line">{r.map((c) => <td key={c} className="px-3 py-2.5">{c}</td>)}</tr>)}</tbody></table>;

export default function SolutionsCompanies() {
  return (
    <InfoPage path="/solutions/companies" phrase="companies" related={['/verification/employers', '/partners', '/partners/fees', '/security']}
      actions={<><Button to="/contact?type=demo">Request a demo</Button><Button to="/verify" variant="secondary">Check a certificate</Button></>}>
      <Section id="two" title="Which of these is your task?" phrase="your task">
        <ul className="grid gap-4 md:grid-cols-2">{PATHS.map(([to, name, text]) => <li key={to} className="rounded-2xl border border-line bg-surface p-6"><h3 className="font-serif">{name}</h3><p className="mt-2 text-muted">{text}</p><p className="mt-3"><a href={to} className="inline-flex min-h-11 items-center gap-2">Read this part<span className="sr-only">: {name}</span><ArrowRight aria-hidden className="size-4" /></a></p></li>)}</ul>
      </Section>
      <Section id="train" title="Training your own people" phrase="your own people">
        <Split figure={<Figure caption="The list of your staff shows progress and status, person by person."><Staff /></Figure>}>
          <p>A company uses the same partner account as a college. The person responsible for training uploads a list of employees with their course and certificate type, sees the price, and confirms.</p>
          <p>Employees study when it suits them. The list shows how far each person is, and a report can be emailed to you every week or month without anyone signing in.</p>
        </Split>
        <Compare caption="Choosing a certificate type for staff training" columns={['To show that someone', 'Certificate type', 'It depends on']} rows={[
          ['Was present at the training', 'Attendance', 'The share of sessions attended'], ['Went through the course', 'Completion', 'The share of the course material, and attendance if the course asks for it'], ['Knows the subject', 'Expert', 'A completed course and a passed exam'],
        ]} />
        <Note title="Not every course offers every type">The page of each <TextLink to="/courses">course</TextLink> lists the types it offers and what is needed for each.</Note>
      </Section>
      <Section id="records" title="Certificates as part of your records" phrase="your records">
        <Facts items={[
          { icon: FileCheck, title: 'The file and the live record', text: 'Keep the PDF in the personnel file. Its QR code opens the current status, so an auditor can confirm it without asking you.' },
          { icon: IdCard, title: 'No end date', text: 'Certificates do not expire on this platform. If your rules demand a refresher every few years, note that date in your own system.' },
          { icon: UserMinus, title: 'When someone leaves', text: 'The certificate remains with the person, and you still see it in your list. Use a private email address if staff should keep access.' },
        ]} />
      </Section>
      <Section id="check" title="Checking what others hand in" phrase="others hand in">
        <Split picture="verify" flip>
          <p>You need no account for this and it costs nothing. Enter the ID printed on the certificate, or scan its code, and compare the name, course, type and date with the paper in front of you.</p>
          <p>For each certificate, note three things in your file: its ID, the day you checked it and the result. A certificate can be withdrawn later, so a check describes the day it was made.</p>
          <p><TextLink to="/verification/employers">The full routine for employers</TextLink></p>
        </Split>
      </Section>
      <Section id="limits" title="What we do not offer" tone="tint">
        <Checklist not items={['No link to your HR software. Lists go in as spreadsheets and come out as exports.', 'No sign-in with your company account. Each person has an own password.', 'No company logo on certificates. The issuer is the organization that runs this site.', 'No certificates for courses that were not set up on this platform.']} />
      </Section>
    </InfoPage>
  );
}
