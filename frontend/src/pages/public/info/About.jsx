import { Building2, GraduationCap, SearchCheck, ShieldCheck } from 'lucide-react';
import { Checklist, Compare, Facts, Figure, InfoPage, Prose, Section, Split } from '@/components/site/info';
import { SamplePaper } from '@/components/site/Miniatures';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

export default function About() {
  const { site } = useSite();
  const name = site.organizationName || 'Our organization';
  return (
    <InfoPage path="/about" phrase="platform" related={['/how-it-works', '/certificates', '/security', '/partners']}
      actions={<><Button to="/courses">See the courses</Button><Button to="/contact" variant="secondary">Contact us</Button></>}>
      <Section id="purpose" title="One place from the lesson to the proof" phrase="the proof">
        <Split figure={<Figure label={null} caption="What it leads to: a certificate with its own ID and a code that opens its check page."><SamplePaper /></Figure>}>
          <p>{name} uses this platform to teach courses online, hold exams and issue certificates. The same platform answers the question that comes up later: is this certificate genuine?</p>
          <p>Because both happen here, a certificate is more than a picture of a document. It is issued from the record of a course, and anyone who has its ID can compare it with that record.</p>
        </Split>
      </Section>
      <Section id="people" title="Who uses it" phrase="Who">
        <Facts items={[
          { icon: GraduationCap, title: 'Learners', text: <>Study, take exams and keep their certificates. <TextLink to="/solutions/learners">For learners</TextLink></> },
          { icon: Building2, title: 'Partners', text: <>Colleges, training centres and companies that enroll groups. <TextLink to="/partners">Partner programme</TextLink></> },
          { icon: SearchCheck, title: 'Anyone who checks', text: <>Employers and others who were shown a certificate. They need no account. <TextLink to="/verification">How checking works</TextLink></> },
          { icon: ShieldCheck, title: 'Our team', text: 'Sets up the courses, reviews partners, enters attendance and answers questions.' },
        ]} />
      </Section>
      <Section id="how" title="How the parts belong together" phrase="belong together" tone="sheet">
        <Compare caption="Parts of the platform" columns={['Part', 'What it holds', 'What follows from it']} rows={[
          ['Course', 'Lessons, sessions and the rules for its certificates', 'Every learner can read the rules beforehand'], ['Enrollment', 'One person in one course, with the certificate types included', 'Progress and attendance are counted here'],
          ['Exam', 'Questions, time, pass mark and number of attempts', 'Passing opens the way to the expert certificate'], ['Certificate', 'Name, course, type, date and an ID that is used only once', 'A public page shows its current status'],
        ]} />
      </Section>
      <Section id="rules" title="Rules that apply to everyone" phrase="everyone">
        <Checklist items={['A certificate is issued only when the requirements of the course are met. Paying alone is not enough.', 'The requirements are checked again before each first issue, whether the platform or a person starts it.', 'A certificate that was withdrawn stays on record as revoked. It does not simply disappear.', 'The public check shows only what is needed to compare a certificate, and never contact details or scores.']} />
      </Section>
      <Section id="not" title="What a certificate from here is not" phrase="is not">
        <Prose>
          <p>It states what a person attended, completed or passed in a course on this platform. It is not a degree or a licence to practise a profession. Whether an employer, school or authority recognises it is their own decision, so ask them before you enroll if that matters to you.</p>
          <p>Is something unclear? <TextLink to="/help">Search the answers</TextLink> or <TextLink to="/contact">write to us</TextLink>{site.supportEmail && <> at {site.supportEmail}</>}.</p>
        </Prose>
      </Section>
    </InfoPage>
  );
}
