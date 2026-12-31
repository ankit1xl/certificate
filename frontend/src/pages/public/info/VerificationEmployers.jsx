import { Compare, InfoPage, Note, Prose, Section, Split, Steps } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';

export default function VerificationEmployers() {
  return (
    <InfoPage path="/verification/employers" phrase="of applicants" actions={<Button to="/verify">Check a certificate</Button>} related={['/verification', '/certificates', '/help/verification']}>
      <Section id="routine" title="A routine for every application" phrase="every application">
        <Split picture="verify">
          <p>A check takes a moment and is best done before the interview. It works from the certificate itself, from a link in the CV or from an ID alone. You need no account and no agreement with us.</p>
          <p>If the application only names a course, ask for the certificate ID. It is printed below the QR code.</p>
        </Split>
        <Steps items={[
          { title: 'Open the verification page yourself', text: <>Go to our <TextLink to="/verify">verification page</TextLink> and type the ID. A link or a code sent with an application could lead to an imitation of this site.</> },
          { title: 'Read the result', text: <>Only “Certificate Verified Successfully” means that it is valid. <TextLink to="/verification">All three results explained</TextLink></> },
          { title: 'Compare four details', text: 'Name, course, type and date of issue on the page with those on the certificate and in the CV.' },
          { title: 'Confirm the person', text: 'Compare the name with an identity document, as you would with any other paper. The check knows certificates, not faces.' },
        ]} />
      </Section>
      <Section id="types" title="What the type tells you" phrase="tells you">
        <Compare caption="What each certificate type says about an applicant" columns={['Type', 'It tells you', 'It does not tell you']} rows={[
          ['Attendance', 'The person attended the required share of the sessions', 'What they learned'],
          ['Completion', 'The person completed the course', 'How well they did in a test'],
          ['Expert', 'The person completed the course and passed an exam', 'The score or the number of attempts'],
        ]} />
        <p>What a course contains and what it asks for is on its page, as long as the course is listed under <TextLink to="/courses">courses</TextLink>. An applicant can also show you their exam results from their own account.</p>
      </Section>
      <Section id="mismatch" title="When something does not fit" phrase="does not fit" tone="tint">
        <Prose>
          <p><strong>Not found.</strong> Type the ID again. The letters I, L, O and U do not occur in its last part, so read them as 1 and 0. If it is still not found, ask the applicant for the PDF.</p>
          <p><strong>Revoked.</strong> This does not have to be bad faith. A certificate is also revoked when it is replaced after a spelling mistake. Ask whether there is a newer one and check that ID.</p>
          <p><strong>Another name.</strong> A changed surname is a common explanation, and an identity or marriage document can settle it. Without an explanation the certificate does not support the application.</p>
        </Prose>
        <Note tone="warn">Give the applicant a chance to answer before you draw a conclusion. If you believe a certificate was forged, <TextLink to="/contact">send us the ID</TextLink>.</Note>
      </Section>
      <Section id="file" title="A note for your files" phrase="your files">
        <p>The page always shows the present status, so write down when you looked. One line is enough:</p>
        <figure className="max-w-2xl rounded-2xl border border-line bg-surface p-5"><blockquote className="text-lg">Certificate [ID], [type], checked on [date] at [web address]. Result: [valid, revoked or not found]. Checked by [name].</blockquote><figcaption className="mt-3 text-sm text-muted">Template with places to fill in</figcaption></figure>
        <p>For a long-term employment you can repeat the check at any time with the same ID. Certificates have no end date, but one can be revoked later.</p>
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['Do I need the applicant’s consent?', 'The page can be opened by anyone who has the ID, and an applicant usually gives you the ID for this purpose. Which rules apply to your records is a question of the law in your country.'],
        ['Can you tell me the applicant’s score?', 'No. We do not show it on the public page. Ask the applicant, who can see it in their account.'],
        ['We want to train our own staff. Is that possible?', <>Yes. Read what the platform offers <TextLink to="/solutions/companies">companies</TextLink>.</>],
      ]} /></Section>
    </InfoPage>
  );
}
