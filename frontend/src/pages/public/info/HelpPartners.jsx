import { HelpContact, HelpSections } from '@/components/site/HelpQuestions';
import { Compare, InfoPage, Section } from '@/components/site/info';
import { Button } from '@/components/ui';

export default function HelpPartners() {
  return (
    <InfoPage path="/help/partners" phrase="partners" related={['/partners/guide', '/partners/bulk-certificates', '/partners/fees', '/solutions/workshops']} actions={<Button to="/help" variant="secondary">Search all questions</Button>}>
      <HelpSections path="/help/partners" />
      <Section id="messages" title="Messages you may see" phrase="Messages" tone="sheet">
        <Compare caption="Messages in the partner account and what to do" columns={['Message', 'Why', 'What to do']} rows={[
          ['Missing columns', 'A heading in the first row is missing or spelled differently', 'Use the headings of the template'],
          ['This exact file was already imported', 'The same file came in before', 'Open the earlier upload. For changes, save a new file'],
          ['Pay the partner registration fee before importing students', 'The fee order is still open', 'Pay it under Payments, then confirm again'],
          ['No price is set for a course', 'Our team has not added a price yet', 'Tell us the course and certificate type'],
          ['Some students were changed by another import', 'Two imports with the same students ran at once', 'Look at the preview again and confirm it once more'],
          ['Only an administrator can waive the registration fee', 'That order cannot be cancelled in your account', 'Write to us'],
        ]} />
      </Section>
      <HelpContact include="Include the name of your organization, and the order number or the file name if it is about an upload." />
    </InfoPage>
  );
}
