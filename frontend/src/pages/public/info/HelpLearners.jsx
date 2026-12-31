import { HelpContact, HelpSections } from '@/components/site/HelpQuestions';
import { Compare, InfoPage, Section } from '@/components/site/info';
import { Button } from '@/components/ui';

export default function HelpLearners() {
  return (
    <InfoPage path="/help/learners" phrase="learners" related={['/how-it-works', '/learning', '/online-exams', '/certificates/share']} actions={<Button to="/help" variant="secondary">Search all questions</Button>}>
      <Section id="where" title="Where to find what" phrase="Where">
        <Compare caption="Pages of a learner account" columns={['You want to', 'Open in your account', 'You find there']} rows={[
          ['Continue a lesson', 'My Courses', 'Lessons, progress, and what is missing for each certificate'], ['Take or repeat an exam', 'Exams', 'Time, pass mark, attempts and opening dates'],
          ['See an exam score', 'Results', 'Every finished attempt'], ['Download a certificate', 'My Certificates', 'PDF, LinkedIn buttons and the check page'], ['Change your password or phone', 'Profile', 'Contact details, password and signed-in devices'],
        ]} />
      </Section>
      <HelpSections path="/help/learners" />
      <HelpContact include="Include the email address of your account and the name of the course, and the certificate ID if it is about a certificate." />
    </InfoPage>
  );
}
