import { Checklist, Compare, Figure, InfoPage, Note, Prose, Section, Split, Steps } from '@/components/site/info';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

const Preview = () => (
  <div aria-hidden className="grid gap-2 text-sm">
    <ul className="grid grid-cols-3 gap-2 text-center">{[['40', 'Rows in file'], ['38', 'Ready'], ['2', 'Problems']].map(([n, name]) => <li key={name} className="rounded-xl bg-surface px-1 py-3"><b className="site-display block text-2xl">{n}</b>{name}</li>)}</ul>
    <ul className="rounded-xl bg-surface px-4">{[['Row 7', 'Email is not valid'], ['Row 23', 'Duplicate of row 11']].map(([row, why]) => <li key={row} className="flex flex-wrap justify-between gap-x-3 py-3 not-first:border-t not-first:border-line"><b className="font-semibold">{row}</b><span className="text-bad">{why}</span></li>)}</ul>
    <p className="rounded-xl bg-primary px-4 py-3 text-center font-semibold text-on-primary">Import 38 rows</p>
  </div>
);

export default function PartnersGuide() {
  const { site } = useSite();
  return (
    <InfoPage path="/partners/guide" phrase="step by step" related={['/partners/bulk-certificates', '/partners/fees', '/help/partners', '/solutions/workshops']}
      actions={<Button to="/partners/register">Start with the application</Button>}>
      <Section id="apply" title="1. Send your application" phrase="application">
        <p>Have these ready, then fill in the <TextLink to="/partners/register">registration form</TextLink> in one go. It cannot be saved half-finished.</p>
        <Checklist items={['Name, type and address of your organization, a contact person and a phone number.', 'An email address that will stay in use. You sign in with it, and it cannot be changed later.', 'Proof that your organization is registered. This is needed in every country.', 'A tax document, if your country asks for one. In India it is the business PAN card.', 'If you wish, one more document, such as a licence or an accreditation.']} />
        <Note title="About the files">PDF, PNG or JPEG{site.maxUploadMb ? `, at most ${site.maxUploadMb} MB for all of them together` : ''}. Choose your country first: the form then names the exact documents. Only staff who manage partners can open them.</Note>
      </Section>
      <Section id="approved" title="2. Wait for the decision" phrase="decision">
        <p>One email confirms that the application arrived, another tells you the result. After approval, sign in with the email address and password from the form. If your dashboard shows a registration fee, pay it first. Without one, you can begin at once.</p>
      </Section>
      <Section id="file" title="3. Prepare the file" phrase="file">
        <Steps items={[
          { title: 'Open Upload Students and download the template', text: 'It is made for your account. The second sheet lists the courses you can use, with their codes.' },
          { title: 'Fill in one row for each student and certificate', text: 'Copy names and addresses from your list as plain values. Use the course code to avoid spelling mistakes in long titles.' },
          { title: 'Read the names once more', text: 'They will be printed. Correcting a name later needs our team and, once a certificate exists, a replacement with a new ID.' },
        ]} />
        <p><TextLink to="/partners/bulk-certificates">All columns, checks and limits</TextLink></p>
      </Section>
      <Section id="preview" title="4. Check the preview" phrase="preview">
        <Split figure={<Figure caption="A preview of 40 rows: 38 can be imported, and 2 are listed with the reason."><Preview /></Figure>}>
          <p>Choose the file and press Check file. No student is created and nobody receives an email at this point. You see three figures, the rows with problems and the full price.</p>
          <p>You can import the ready rows now and send the corrected ones later, or discard the preview and begin again. A preview you leave open stays in Upload History as “Not confirmed”.</p>
        </Split>
      </Section>
      <Section id="pay" title="5. Confirm and pay" phrase="pay">
        <Prose>
          <p>The import button creates the enrollments and one order. The students still know nothing: their emails go out when the order is paid, or at once if nothing is due.</p>
          <p>Pay online from the order page if online payment is set up, or arrange a bank transfer with us and give the order number. If an attempt fails, the order stays open and you can try again.</p>
        </Prose>
      </Section>
      <Section id="follow" title="6. Follow the first days" phrase="first days">
        <p>New students receive a link to choose a password. It works for 7 days; after that they use “Forgot password”. Tell your students to expect the message and to look in their spam folder.</p>
        <Compare caption="What the status of an enrollment means" columns={['Status', 'Meaning', 'What you can do']} rows={[
          ['Awaiting payment', 'The order is not paid', 'Pay or cancel it under Payments'], ['In progress', 'The student has access', 'Watch progress and attendance'], ['Completed', 'The lessons are finished, or our team marked the course as completed', 'Look for the certificate. If there is none, check the attendance and the exam'], ['Cancelled', 'Access has ended', 'Write to us if this is unexpected'],
        ]} />
      </Section>
      <Section id="certificates" title="7. Receive the certificates" phrase="certificates" tone="tint">
        <p>A certificate normally appears as soon as a student meets its requirements, so a batch fills up over days, not all at once. The student is told by email. On your Certificates page you can filter by date and download the valid ones as a ZIP file, up to 500 at a time.</p>
        <Note tone="warn" title="If certificates are missing">Compare the student’s progress and attendance with the rules on the course page. For taught sessions, check that you sent us the attendance list.</Note>
      </Section>
    </InfoPage>
  );
}
