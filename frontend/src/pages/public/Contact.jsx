import { Mail, Phone } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import LeadForm from '@/components/LeadForm';
import PageBanner from '@/components/site/PageBanner';
import { Card, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { useTitle } from '@/lib/hooks';

const VARIANTS = {
  demo: ['Request a demo', 'Tell us about your organization and we will arrange a walkthrough.', 'Demo request', 'Request demo'],
  callback: ['Request a callback', 'Leave your phone number and a good time to call.', 'Callback request', 'Request callback'],
  partner: ['Partner enquiry', 'Ask us anything before you register.', 'Partner enquiry', 'Send enquiry'],
};
const OTHER = [['/help', 'Help', 'Answers for learners, partners and anyone checking a certificate.'], ['/verify', 'Verify a certificate', 'Enter its ID to see whether it is genuine.'], ['/courses', 'Courses', 'See what each course covers.'], ['/partners/register', 'Register as a partner', 'For colleges, training centres and companies.']];
export default function Contact() {
  const { site } = useSite();
  const [params] = useSearchParams();
  const type = VARIANTS[params.get('type')] ? params.get('type') : null;
  const [title, text, source, action] = VARIANTS[type] ?? ['Contact us', 'Send a question and our team will reply by email.', 'Contact page', 'Send enquiry'];
  useTitle(title);
  return (
    <>
      <PageBanner eyebrow="Contact" title={title} text={text} />
      <div className="site-width site-body site-beside">
        <Card><LeadForm key={type} source={source} enquiryType={type ?? undefined} action={action} /></Card>
        <aside aria-label="Other ways to get help" className="site-aside">
          {(site.supportEmail || site.supportPhone) && <div className="mb-8"><h2>Reach us directly</h2>{site.supportEmail && <a className="site-reach" href={`mailto:${site.supportEmail}`}><Mail aria-hidden />{site.supportEmail}</a>}{site.supportPhone && <a className="site-reach" href={`tel:${site.supportPhone}`}><Phone aria-hidden />{site.supportPhone}</a>}</div>}
          <h2>You may be looking for</h2>
          <ul className="site-other">{OTHER.map(([to, name, note]) => <li key={to}><TextLink to={to}>{name}</TextLink><p className="text-muted">{note}</p></li>)}</ul>
        </aside>
      </div>
    </>
  );
}
