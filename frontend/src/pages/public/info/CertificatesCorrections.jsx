import { ArrowRight } from 'lucide-react';
import { Checklist, Compare, Figure, InfoPage, Note, Section, Steps } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Badge, Button, TextLink } from '@/components/ui';

const Before = ({ id, name, tone, status }) => <div className="min-w-0 rounded-xl border border-line bg-surface p-4"><Badge tone={tone}>{status}</Badge><p className="mt-3 font-serif text-xl">{name}</p><p className="mt-1 text-sm text-muted">{id}</p></div>;

export default function CertificatesCorrections() {
  return (
    <InfoPage path="/certificates/corrections" phrase="certificate" actions={<Button to="/contact">Ask for a correction</Button>} related={['/certificates/sample', '/verification', '/help/learners']}>
      <Section id="replace" title="Certificates are replaced, never edited" phrase="never edited">
        <p>What is printed on a certificate is fixed on the day it is issued. To correct something, our team issues a new certificate and the earlier one becomes invalid. That way there is always one record that counts.</p>
        <Figure caption="The replacement has its own ID. The earlier ID stays in our records and shows as revoked.">
          <div aria-hidden className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]"><Before status="Revoked" tone="bad" name="Ful name" id="Earlier ID" /><ArrowRight className="mx-auto size-6 text-muted max-sm:rotate-90" /><Before status="Valid" tone="good" name="Full name" id="New ID" /></div>
        </Figure>
      </Section>
      <Section id="name" title="If your name is wrong" phrase="wrong">
        <Steps items={[
          { title: 'Write to us', text: <>Use the <TextLink to="/contact">contact page</TextLink>. Give the certificate ID and the exact spelling you need. If your college or company enrolled you, you can also ask them to pass it on.</> },
          { title: 'We correct your profile', text: 'You cannot change your name yourself, because it is printed on certificates. We may ask how the name can be confirmed.' },
          { title: 'We issue the replacement', text: 'It takes the corrected name from your profile and carries a new ID and a new date of issue.' },
          { title: 'You use the new one', text: 'You receive an email with the new ID. Download the new PDF and replace the old one wherever you have used it.' },
        ]} />
        <Note title="Corrected before the certificate is issued?">Then nothing needs to be replaced. The certificate is printed with the name that stands in your profile on that day.</Note>
      </Section>
      <Section id="links" title="What to update yourself" phrase="yourself" tone="sheet">
        <p>The old link does not forward to the new certificate. It says that the certificate was revoked. Check these places:</p>
        <Checklist items={['The entry on your LinkedIn profile: both the ID and the link', 'Your CV and your website or portfolio', 'Applications that are still open: send the new PDF with a short explanation', 'Printed copies: replace them']} />
      </Section>
      <Section id="why" title="Why a certificate shows as revoked" phrase="revoked">
        <p>There are two reasons, and the public page looks the same for both. It shows the ID, the issuer and the date on which the certificate was revoked, but neither the reason nor the name.</p>
        <Compare caption="Replaced and withdrawn certificates" columns={['Question', 'Replaced', 'Withdrawn']} rows={[
          ['What happened', 'A new certificate took its place, for example after a wrong name', 'It was taken back without a new one'],
          ['Is there a valid certificate?', 'Yes, under a new ID', 'No'],
          ['What the holder gets', 'An email with the new ID', 'An email that names the certificate'],
          ['The old PDF in the account', 'No longer offered', 'Can no longer be downloaded'],
        ]} />
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['My certificate was revoked and I do not know why.', <>The email and the public page do not state the reason. <TextLink to="/contact">Ask us</TextLink> with the certificate ID. The person who revoked it had to record a reason.</>],
        ['Can the course title or the date be corrected?', 'The replacement prints the title the course has on that day, and always the date on which the replacement was issued. An earlier date cannot be chosen.'],
        ['Do I have to take the exam again?', 'No. Your progress, attendance and results stay as they are. Only the certificate is made again.'],
        ['I lost my PDF. Do I need a replacement?', <>No. Sign in and download it again, as often as you like. The ID stays the same. <TextLink to="/certificates/share">Downloading and sharing</TextLink></>],
      ]} /></Section>
    </InfoPage>
  );
}
