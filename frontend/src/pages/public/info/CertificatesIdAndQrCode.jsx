import { FakeCode } from '@/components/site/Miniatures';
import { Checklist, Compare, Figure, InfoPage, Note, Section, Split } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import VerifyBar from '@/components/site/VerifyBar';
import { TextLink } from '@/components/ui';

const PARTS = [['CERT', 'The same on every certificate.'], ['2026', 'The year in which the certificate was issued.'], ['XXXXXXXX', 'Eight random letters and digits. They are not counted up, so one ID tells nothing about the next.']];

export default function CertificatesIdAndQrCode() {
  return (
    <InfoPage path="/certificates/id-and-qr-code" phrase="QR code" related={['/verification', '/certificates/sample', '/security']}>
      <Section id="made" title="How the ID is made up" phrase="made up">
        <p>Every certificate gets its own ID when it is issued. It has three parts, joined by hyphens.</p>
        <ol className="q-id">{PARTS.map(([code, text]) => <li key={code}><code>{code}</code><p className="mt-2 text-muted">{text}</p></li>)}</ol>
        <p>No two certificates share an ID, and an ID is never given out again. If a certificate is replaced, the replacement has a new one.</p>
      </Section>
      <Section id="typing" title="Typing it from paper" phrase="from paper" tone="tint">
        <Checklist items={['The letters I, L, O and U are never used in the random part. What looks like an O is a zero, and what looks like an I or an L is a one.', 'Capital and small letters make no difference.', 'The hyphens belong to the ID, so type them too.']} />
        <VerifyBar />
      </Section>
      <Section id="code" title="What the QR code contains" phrase="QR code">
        <Split figure={<Figure caption="A drawing that only looks like a code. It cannot be scanned."><div aria-hidden className="q-code"><FakeCode /></div></Figure>}>
          <p>Only a web address: that of the certificate’s page on this site, ending with its ID. There is no name, score or other personal detail in the code itself.</p>
          <p>Point the camera of your phone at the code and open the link it offers. You arrive at the current result without typing anything. No app or account is needed.</p>
        </Split>
        <Note tone="warn" title="Look at the address">A forged certificate can carry a code that leads to a copy of this site. Before you trust the result, compare the web address in your browser with the one you know, or type the ID on our <TextLink to="/verify">verification page</TextLink> yourself.</Note>
      </Section>
      <Section id="which" title="Code, link or ID" phrase="or ID">
        <p>All three end at the same record. Use whichever suits what you have in front of you.</p>
        <Compare caption="When to use the code, the link or the ID" columns={['You have', 'Use', 'How']} rows={[
          ['A printed certificate', 'The QR code', 'Scan it with a phone camera'],
          ['A PDF on a computer', 'The ID', 'Copy it from under the code and paste it into the field above'],
          ['A message or a LinkedIn profile', 'The link', 'Open it and check that it leads to this site'],
          ['Only the ID on a CV', 'The ID', 'Type it into the field above'],
        ]} />
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['The code cannot be scanned.', 'Printed very small, folded or photographed at an angle, a code becomes unreadable. Type the ID printed below it instead.'],
        ['Can someone find my certificate by guessing?', 'That is very unlikely. The random part has more than a trillion possible combinations, and the number of checks per minute is limited.'],
        ['Is the ID a secret?', <>No, it is meant to be passed on. But anyone who has it can see the name, course, type and date on the public page. More in <TextLink to="/security">what is protected</TextLink>.</>],
      ]} /></Section>
    </InfoPage>
  );
}
