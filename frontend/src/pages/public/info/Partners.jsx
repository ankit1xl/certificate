import { Award, CalendarClock, CreditCard, FileSpreadsheet, History, Users } from 'lucide-react';
import { Checklist, Compare, Facts, InfoPage, LinkRows, Note, Section, Split, Steps } from '@/components/site/info';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

export default function Partners() {
  const { site } = useSite();
  return (
    <InfoPage path="/partners" phrase="partner programme" related={['/partners/guide', '/partners/bulk-certificates', '/partners/fees', '/help/partners']}
      actions={<><Button to="/partners/register">Register as a partner</Button><Button to="/contact?type=partner" variant="secondary">Ask a question first</Button></>}>
      <Section id="what" title="Enroll a group, not one person at a time" phrase="a group">
        <Split picture="group">
          <p>A partner is an organization that enrolls its own people in our courses: students, trainees, employees or the participants of an event. You send a list, pay once for the batch and follow everyone from one account.</p>
          <p>The courses, the exams and the certificates come from us. You do not need to run any software of your own.</p>
        </Split>
      </Section>
      <Section id="who" title="Who can apply">
        <p>Colleges and universities, schools, training centres, companies, non-profits and government bodies. If you are none of these, choose “Other” in the form. The software sets no minimum number of students, but a price can start from a certain number of rows. The preview shows whether your file has a price.</p>
        <LinkRows items={['/solutions/colleges', '/solutions/training-centres', '/solutions/companies', '/solutions/workshops']} />
      </Section>
      <Section id="account" title="What the partner account contains" phrase="partner account">
        <Facts boxed items={[
          { icon: FileSpreadsheet, title: 'Upload', text: 'A template to fill in, the courses you can use, and a check of your file before it counts.' },
          { icon: Users, title: 'Students', text: 'Progress, attendance and status for every enrollment made by you.' },
          { icon: CreditCard, title: 'Payments', text: 'Each order with its price breakdown and its status.' },
          { icon: Award, title: 'Certificates', text: 'Filter, download one PDF or up to 500 together, open the check page.' },
          { icon: History, title: 'Upload history', text: 'The files you imported or left unconfirmed, with their rows and orders.' },
          { icon: CalendarClock, title: 'Scheduled reports', text: 'Summaries by email, daily, weekly or monthly, about your own students.' },
        ]} />
      </Section>
      <Section id="approval" title="From application to first upload" phrase="first upload" tone="deep">
        <Steps row items={[
          { title: 'Apply', text: 'Send the form with your organization, a contact person and the documents your country asks for.' },
          { title: 'We review', text: 'You receive the decision by email. Until then, you cannot sign in.' },
          { title: 'Registration fee', text: 'Only if one is set. It is shown on your dashboard and paid before the first import.' },
          { title: 'Upload', text: 'Start with a small file if you like. Checking it is free.' },
        ]} />
      </Section>
      <Section id="documents" title="Documents we ask for" phrase="Documents">
        <p>We check that an organization exists before it can enroll people. The form shows the exact documents as soon as you choose your country.</p>
        <Compare caption="Verification documents" columns={['Document', 'When it is needed', 'Example']} rows={[
          ['Proof of registration', 'Always', 'A company, school or charity registration'],
          ['Tax document', 'In some countries', 'In India, the business PAN card'],
          ['Supporting document', 'If you want to add one', 'A licence, an accreditation or a letter of authorisation'],
        ]} />
        <Note>Send PDF, PNG or JPEG files{site.maxUploadMb ? `, at most ${site.maxUploadMb} MB together` : ''}. Only staff who manage partners can open them.</Note>
      </Section>
      <Section id="tasks" title="What stays with us">
        <p>Some things only our team can do. This keeps every certificate under the same rules, whichever partner enrolled the student.</p>
        <Checklist items={['Setting up courses, lessons, exams and prices.', 'Entering attendance, from the lists you send.', <>Correcting names and <TextLink to="/certificates/corrections">replacing certificates</TextLink>.</>, 'Revoking a certificate.']} />
        <Note title="Whose name is on the certificate?">{site.organizationName || 'Our organization'} is the issuer. The name of a partner is not printed on the certificate and is not shown when someone checks it.</Note>
      </Section>
    </InfoPage>
  );
}
