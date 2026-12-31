import { BadgePlus, FileDown, Link2, Send } from 'lucide-react';
import { Checklist, Compare, Facts, InfoPage, Note, Section, Split, Steps } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';

export default function CertificatesShare() {
  return (
    <InfoPage path="/certificates/share" phrase="your certificate" actions={<Button to="/login">Sign in to your certificates</Button>} related={['/certificates/sample', '/certificates/corrections', '/verification/employers']}>
      <Section id="ways" title="Four ways to use it" phrase="to use it">
        <p>Sign in and open “My Certificates”. Each valid certificate has these options beside its ID and date.</p>
        <Facts boxed items={[
          { icon: FileDown, title: 'Download PDF', text: 'The certificate as a file, named after its ID. For printing, uploading and attaching.' },
          { icon: Link2, title: 'Open verification page', text: 'The public page of this certificate. Copy its address from the browser to send it.' },
          { icon: Send, title: 'Share on LinkedIn', text: 'Starts a LinkedIn post with the link. You write the text and decide whether to publish it.' },
          { icon: BadgePlus, title: 'Add to LinkedIn profile', text: 'Opens LinkedIn’s own form with the details of the certificate filled in.' },
        ]} />
      </Section>
      <Section id="pdf-or-link" title="PDF or link" phrase="or link">
        <p>The PDF shows the certificate. The link proves it. If you can, send both.</p>
        <Compare caption="Differences between the PDF and the verification link" columns={['What matters', 'PDF', 'Link']} rows={[
          ['Can be printed and attached', true, false],
          ['Shows the full design with the signature', true, false],
          ['Always shows the current status', false, true],
          ['Can be opened without an account', true, true],
          ['Works without an internet connection', true, false],
        ]} />
      </Section>
      <Section id="linkedin" title="Adding it to your LinkedIn profile" phrase="LinkedIn profile" tone="tint">
        <Steps items={[
          { title: 'Choose “Add to LinkedIn profile”', text: 'LinkedIn opens in a new window and may ask you to sign in there.' },
          { title: 'Check the form', text: 'The course with its certificate type, the issuer, month and year, the certificate ID and the link are filled in.' },
          { title: 'Save it on LinkedIn', text: 'Visitors to your profile can then open the link and see the result of the check for themselves.' },
        ]} />
        <p>We do not post anything in your name and have no access to your LinkedIn account. The buttons only open LinkedIn with these details.</p>
      </Section>
      <Section id="visible" title="What people see through your link" phrase="see through your link">
        <Split picture="closing">
          <Checklist items={['Your name, the course and the type of certificate', 'The date of issue and the issuer', 'Whether the certificate is valid or revoked']} />
          <p>They do not see your contact details, scores, attendance or other certificates.</p>
        </Split>
        <Note>The page can be opened by everyone who has the link or the ID. Share it only where you are happy for your name to be seen together with the course.</Note>
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['How long does my link work?', 'It has no end date. It shows the certificate as valid unless the certificate is revoked or replaced.'],
        ['The download is not offered any more.', <>The certificate was revoked. Your account shows this too. Read what that can mean under <TextLink to="/certificates/corrections">corrections</TextLink>.</>],
        ['Can my college or company download my certificate?', 'Yes, if it enrolled you as a partner. It can download the certificates of its own students, also many at once.'],
        ['What does the PDF weigh against a printed certificate?', 'It is the same certificate. The QR code works on paper and on a screen.'],
      ]} /></Section>
    </InfoPage>
  );
}
