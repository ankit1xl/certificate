import { Plus } from 'lucide-react';
import { TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { SectionHead } from '.';

const questions = (selfRegistration) => [
  ['How do I check a certificate?', <>Enter its ID on the <TextLink to="/verify">verification page</TextLink>, or scan its QR code with a phone camera. The answer is valid, revoked or not found. It is free and needs no account.</>],
  ['How do I join a course?', <>Open the <TextLink to="/courses">course</TextLink> and send us a message from its page. You are enrolled by our team or by your institution.{selfRegistration ? <> You can <TextLink to="/register">create an account</TextLink> beforehand, but an account alone does not enroll you.</> : ' You then receive an email with a link to set your password.'}</>],
  ['Do I have to pass an exam?', <>Only for an expert certificate. Attendance certificates depend on the sessions you attended, and completion certificates on finishing the course. A course can also ask for a minimum attendance. <TextLink to="/certificates">Compare the three types</TextLink>.</>],
  ['Does a certificate expire?', 'No, certificates have no end date. One stays valid unless it is revoked or replaced.'],
  ['What if my name is wrong on the certificate?', <><TextLink to="/contact">Contact us</TextLink>. After correcting the name we can issue a replacement. It gets a new ID, and the earlier certificate then shows as revoked.</>],
  ['How does a college or company get started?', <><TextLink to="/partners/register">Register as a partner</TextLink>. Once we approve the registration, you can upload your students. You see the total before you confirm, and enrollments start after payment. A registration fee, if one applies, is paid first.</>],
];

/** Questions that open one by one. items: [question, answer], and the answer may contain links. */
export const QuestionList = ({ items }) => <div className="site-faq">{items.map(([question, answer]) => <details key={question}><summary><h3 className="font-serif">{question}</h3><Plus aria-hidden /></summary><div>{answer}</div></details>)}</div>;

export default function Questions() {
  const { site } = useSite();
  return (
    <section className="site-section site-width site-questions">
      <SectionHead eyebrow="Questions" title="Before you start" phrase="start" text={<>More answers are in the <TextLink to="/help">help section</TextLink>. Something else? <TextLink to="/contact">Write to us</TextLink>.</>} />
      <QuestionList items={questions(site.allowStudentRegistration)} />
    </section>
  );
}
