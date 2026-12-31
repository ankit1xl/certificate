import { Checklist, Figure, InfoPage, Note, Section } from '@/components/site/info';
import { FakeCode } from '@/components/site/Miniatures';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

const Mark = ({ n }) => <span className="site-mark">{n}</span>;
/** The same arrangement as services/pdfService.js. The code is a drawing and cannot be scanned. */
const Paper = ({ organization }) => (
  <div aria-hidden className="q-cert">
    <p className="font-semibold"><Mark n={1} />{organization || 'Name of the organization'}</p>
    <p className="q-cert-title"><Mark n={2} />Certificate of Completion</p>
    <p className="q-cert-small">This is to certify that</p>
    <p className="q-cert-name"><Mark n={3} />Full name</p>
    <p><Mark n={4} />has successfully completed the course Course title.</p>
    <div className="q-cert-foot">
      <div><Mark n={5} /><b>DD Month YYYY</b><span className="q-cert-line">Date of issue</span></div>
      <div><Mark n={6} /><FakeCode /><b>CERT-SAMPLE</b><span className="text-xs">Verify at the address printed here</span></div>
      <div><Mark n={7} /><span className="q-cert-line"><b>Name of the signatory</b><br />Position</span></div>
    </div>
  </div>
);
const NOTES = [
  ['Issuer', 'The organization that issued the certificate, with its logo above the name if it uses one. The public check shows the same name.'],
  ['Title', 'Names the type: attendance, completion or expertise. The organization can choose its own wording for each type.'],
  ['Name of the holder', 'Taken from the profile on the day of issue. A later change of the profile does not alter a certificate that exists.'],
  ['What was achieved', 'One sentence with the full title of the course. On an attendance certificate it speaks of attending, on an expert certificate it also mentions the exam.'],
  ['Date of issue', 'The day the certificate was issued, not the day the course began. A replacement carries the date on which it was made.'],
  ['QR code and certificate ID', 'Both lead to the same public record. The full web address is printed underneath for anyone who cannot scan.'],
  ['Signature', 'The name and position of the person who signs, above it a picture of the signature if the organization has added one.'],
];

export default function CertificatesSample() {
  const { site } = useSite();
  return (
    <InfoPage path="/certificates/sample" phrase="explained" actions={<Button to="/verify" variant="secondary">Check a real certificate</Button>} related={['/certificates/id-and-qr-code', '/certificates', '/certificates/share']}>
      <Section id="sample" title="The parts of a certificate" phrase="certificate">
        <Figure caption="A drawing with invented contents. Real certificates are PDF files on one A4 page in landscape format, and each type can have its own colors and border."><Paper organization={site.organizationName} /></Figure>
        <ol className="q-notes">{NOTES.map(([title, text], i) => <li key={title}><span aria-hidden className="site-mark">{i + 1}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
      </Section>
      <Section id="absent" title="What is not on it" phrase="not on it" tone="sheet">
        <p>A certificate states what was achieved and nothing private. You will not find these on it:</p>
        <Checklist not items={['An exam score, a grade or an attendance percentage', 'An email address, phone number, address or date of birth', 'An end date, because certificates do not expire']} />
      </Section>
      <Section id="paper" title="The paper is not the proof" phrase="not the proof">
        <p>A PDF or a printout can be copied and changed. What counts is the record behind the ID. If a certificate shows one name and the <TextLink to="/verify">public check</TextLink> shows another, trust the check.</p>
        <Note>The look can also differ between two genuine certificates, because an organization may change its colors, logo or wording over time. A different design alone is no sign of a forgery.</Note>
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['Can my name be printed in an Indian script?', 'Yes. The certificate is printed with the name as it stands in your profile. Besides Latin letters, Devanagari, Gujarati, Bengali, Gurmukhi, Tamil, Telugu, Kannada and Malayalam are supported.'],
        ['What if my name is very long?', 'It is set in smaller letters so that it fits on one line.'],
        ['Will the organization send me a printed copy?', <>The certificate you receive here is a PDF that you can print yourself. If you need a signed paper copy, <TextLink to="/contact">ask us</TextLink> whether that is possible.</>],
      ]} /></Section>
    </InfoPage>
  );
}
