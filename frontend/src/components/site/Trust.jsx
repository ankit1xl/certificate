import { EyeOff, ShieldCheck } from 'lucide-react';
import { TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { SectionHead } from '.';

// Matches certificateService.verifyCertificate and pages/public/Verify; change them together. The heading differs on purpose, so nobody (e2e included) takes the sample for a real result.
const rows = (organization) => [
  ['Certificate ID', 'CERT-SAMPLE'], ['Student name', 'Name of the student', 2], ['Course name', 'Name of the course'],
  ['Certificate type', 'Completion'], ['Issue date', 'DD Month YYYY'], ['Issued by', organization || 'Name of the organization', 3],
];
const NOTES = [
  ['The current status', 'Looked up each time the page is opened. If a certificate is withdrawn, the same link says so.'],
  ['What was certified', 'The name, course, type and date recorded when the certificate was issued.'],
  ['Who issued it', 'The organization named on the certificate.'],
];
const Mark = ({ n }) => <span aria-hidden className="site-mark">{n}</span>;

export default function Trust() {
  const { site } = useSite();
  return (
    <section className="site-section site-width">
      <SectionHead eyebrow="What a check shows" title="Enough to confirm a certificate, and nothing more" phrase="nothing more" />
      <div className="site-shows">
        <figure className="site-shows-result">
          <figcaption className="site-sample">Sample result</figcaption>
          <div className="site-shows-result-head"><ShieldCheck aria-hidden /><div><p>This certificate is valid</p><p>It is genuine and has not been revoked.</p></div><Mark n={1} /></div>
          <dl>{rows(site.organizationName).map(([label, value, n]) => <div key={label}><dt>{label}</dt><dd>{value}{n && <Mark n={n} />}</dd></div>)}</dl>
        </figure>
        <ol className="site-notes">{NOTES.map(([title, text], i) => <li key={title}><Mark n={i + 1} /><div><h3 className="font-serif">{title}</h3><p>{text}</p></div></li>)}</ol>
      </div>
      <div className="site-never">
        <h3 className="font-serif"><EyeOff aria-hidden />Never shown</h3>
        <p>Email address, phone number, exam scores, attendance and payments.</p>
        <p>For a revoked certificate, the student and course are left out too. Only the ID, the date it was revoked and the issuer appear.</p>
      </div>
      <p className="mt-4 flex flex-wrap gap-x-8"><TextLink to="/verification" className="inline-flex min-h-11 items-center">How a check works</TextLink><TextLink to="/security" className="inline-flex min-h-11 items-center">What is protected, and how</TextLink></p>
    </section>
  );
}
