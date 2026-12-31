import { HelpContact, HelpSections } from '@/components/site/HelpQuestions';
import VerifyBar from '@/components/site/VerifyBar';
import { InfoPage, Section, Steps } from '@/components/site/info';

export default function HelpVerification() {
  return (
    <InfoPage path="/help/verification" phrase="checking" related={['/verification', '/verification/employers', '/certificates/id-and-qr-code', '/certificates/corrections']}>
      <Section id="now" title="Check one now" phrase="now">
        <VerifyBar />
      </Section>
      <Section id="scan" title="When the QR code does not work" phrase="does not work">
        <Steps items={[
          { title: 'Make the code easy to see', text: 'Lay the paper flat, avoid reflections, and keep the whole code in the picture with a little space around it. On a screen, enlarge the page.' },
          { title: 'Type the ID instead', text: 'It is printed under the code and leads to the same answer.' },
          { title: 'Look at the address that opened', text: 'It must be the address of this site, followed by /verify/ and the ID. A code that opens another site is not ours, whatever that page says.' },
        ]} />
      </Section>
      <HelpSections path="/help/verification" />
      <HelpContact include="Include the certificate ID and describe what does not match. You do not need to be the holder of the certificate." />
    </InfoPage>
  );
}
