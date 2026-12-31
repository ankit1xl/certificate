import { useSearchParams } from 'react-router-dom';
import LeadForm from '@/components/LeadForm';
import { Card } from '@/components/ui';
import { useTitle } from '@/lib/hooks';

const VARIANTS = {
  demo: ['Request a demo', 'Tell us about your organization and we will arrange a walkthrough.', 'Demo request', 'Request demo'],
  callback: ['Request a callback', 'Leave your phone number and a good time to call.', 'Callback request', 'Request callback'],
  partner: ['Partner enquiry', 'Ask us anything before you register.', 'Partner enquiry', 'Send enquiry'],
};
export default function Contact() {
  const [params] = useSearchParams();
  const type = VARIANTS[params.get('type')] ? params.get('type') : null;
  const [title, text, source, action] = VARIANTS[type] ?? ['Contact us', 'Send a question and our team will reply by email.', 'Contact page', 'Send enquiry'];
  useTitle(title);
  return <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6"><h1 className="font-serif text-3xl font-semibold">{title}</h1><p className="mt-2 mb-6 text-muted">{text}</p><Card><LeadForm key={type} source={source} enquiryType={type ?? undefined} action={action} /></Card></div>;
}
