import { CircleX, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Checklist, InfoPage, Note, Section, Steps } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import VerifyBar from '@/components/site/VerifyBar';
import { TextLink } from '@/components/ui';

const RESULTS = [
  { icon: ShieldCheck, head: 'bg-good-soft text-good', title: 'Valid', says: 'The certificate was issued here and has not been withdrawn.', shows: 'Name, course, type, date of issue and issuer.', action: 'Compare these details with the certificate in front of you. Only if they match is it the right one.' },
  { icon: TriangleAlert, head: 'bg-warn-soft text-warn', title: 'Revoked', says: 'The certificate existed, but it has been withdrawn or replaced.', shows: 'The date it was revoked and the issuer. The name and the course are left out.', action: 'Do not accept it. Ask the holder whether there is a newer certificate and check its ID.' },
  { icon: CircleX, head: 'bg-bad-soft text-bad', title: 'Not found', says: 'No certificate has this ID.', shows: 'Only the ID that was entered.', action: 'Look for typing mistakes first. If the ID is correct, the certificate was not issued here.' },
];

export default function Verification() {
  return (
    <InfoPage path="/verification" phrase="certificate check" related={['/verification/employers', '/certificates/id-and-qr-code', '/help/verification', '/security']}>
      <Section id="check" title="Check one now" phrase="now">
        <p>The ID is printed below the QR code. The check is free and needs no account.</p>
        <VerifyBar />
      </Section>
      <Section id="behind" title="What happens when you check" phrase="when you check">
        <Steps row items={[
          { title: 'You enter or scan', text: 'Typing the ID, opening the link and scanning the code all ask the same question.' },
          { title: 'We look it up', text: 'The ID is searched in the records of issued certificates at that moment. Nothing is read from the paper or the PDF.' },
          { title: 'You see the status', text: 'If a certificate was withdrawn an hour ago, the page already says so.' },
        ]} />
      </Section>
      <Section id="results" title="The three results and what to do" phrase="what to do">
        <ul className="q-results lg:grid-cols-3">{RESULTS.map(({ icon: Icon, head, title, says, shows, action }) => (
          <li key={title}><div className={head}><Icon aria-hidden /><h3>{title}</h3></div><div><p>{says}</p><p><b className="font-semibold">You see:</b> {shows}</p><p><b className="font-semibold">What to do:</b> {action}</p></div></li>
        ))}</ul>
        <Note title="An error message is not a result">If the page cannot load, for example because the connection is down, nothing has been decided about the certificate. Try again later.</Note>
      </Section>
      <Section id="limits" title="What a check cannot tell you" phrase="cannot tell you" tone="deep">
        <Checklist not items={['Whether the person in front of you is the person named. For that you need an identity document.', 'How well someone did. Scores and attendance are not shown.', 'Anything about certificates from other organizations. Those have to be checked with their own issuer.']} />
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['The name on the paper differs from the name on the page.', <>Do not accept the paper as it is. It may have been altered, or it belongs to somebody else. Ask the holder, and <TextLink to="/contact">tell us</TextLink> the ID if you suspect a forgery.</>],
        ['Can I search by name instead?', 'No. You need the ID, so that nobody can look up which certificates a person has.'],
        ['Is the holder told about my check?', 'No. The check is recorded for our team with its time, result and the type of device, but the holder receives no message, and you are not asked who you are.'],
        ['Can I check many certificates?', 'Yes, one after the other. About 20 checks per minute are possible from one internet connection. After that you wait a minute.'],
      ]} /></Section>
    </InfoPage>
  );
}
