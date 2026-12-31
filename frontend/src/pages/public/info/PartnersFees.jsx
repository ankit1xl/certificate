import { Checklist, Compare, Figure, InfoPage, Note, Section, Split, Steps } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

const LINES = [
  ['Course title, completion × 2', '2 × course fee, 2 × certificate fee'],
  ['Course title, expert × 1', '1 × certificate fee'],
  ['Discount', 'Taken off each line'],
  ['Bulk upload fee', 'Once for the file'],
  ['Tax', 'On the sum of the above'],
];
const Breakdown = () => <dl className="rounded-xl bg-surface px-4 py-2 text-sm">{LINES.map(([name, how]) => <div key={name} className="grid gap-x-4 border-line py-2.5 not-first:border-t sm:grid-cols-2"><dt className="font-semibold">{name}</dt><dd className="text-muted">{how}</dd></div>)}<div className="flex justify-between gap-4 border-t-2 border-line py-3"><dt className="font-semibold">Total</dt><dd className="font-semibold">One amount in rupees</dd></div></dl>;

export default function PartnersFees() {
  const { site } = useSite();
  return (
    <InfoPage path="/partners/fees" phrase="worked out" related={['/partners/guide', '/partners/bulk-certificates', '/partners', '/help/partners']}
      actions={<><Button to="/contact?type=partner">Ask for our prices</Button><Button to="/partners/register" variant="secondary">Register as a partner</Button></>}>
      <Section id="see" title="You see the total before you owe anything" phrase="before you owe anything">
        <p>Prices depend on the course, the certificate type and sometimes on the partner, so this page explains the method, not the amounts. For real figures, upload a file: the preview shows the full breakdown, and you can discard it at no cost.</p>
      </Section>
      <Section id="parts" title="The parts a price can have" phrase="can have" tone="sheet">
        <p>Not every part is used. Only the ones that are set appear in your breakdown.</p>
        <Compare caption="Parts of a price and how they are counted" columns={['Part', 'Counted']} rows={[
          ['Course fee', 'Once for each student and course, even with two or three certificates'],
          ['Certificate fee', 'For each certificate, that is for each row'],
          ['Per-student fee', 'For each row of the file'],
          ['Discount', 'Taken off a line. It can depend on the course, the type, your organization or the number of rows'],
          ['Bulk upload fee', 'Once for each file'],
          ['Service charge', 'Once for each file, as a fixed amount or a percentage'],
          ['Tax', 'A percentage of everything above'],
          ['Registration fee', 'Once, after your organization is approved. It is a separate order'],
        ]} />
      </Section>
      <Section id="order" title="In which order it is calculated" phrase="order">
        <Split figure={<Figure caption="Two students in one course. Student 1 registers for completion and expert, student 2 for completion only."><Breakdown /></Figure>}>
          <Steps items={[
            { title: 'Rows are grouped', text: 'All ready rows with the same course and certificate type form one line.' },
            { title: 'The closest price is used', text: 'A price made for your organization comes before one for the course, and that comes before a general one.' },
            { title: 'The best discount is taken off', text: 'If several fit a line, the one that saves the most counts. Discounts are not added together.' },
            { title: 'Charges and tax are added', text: 'First the charges for the whole file, then the tax.' },
          ]} />
        </Split>
      </Section>
      <Section id="fixed" title="What can no longer change" phrase="no longer change">
        <Checklist items={['When you confirm, the prices of that moment are stored with the order. Later changes do not touch it.', 'A course fee that was paid for a student is not charged again when you add another certificate of the same course.', 'If the total is zero, there is nothing to pay and the students are enrolled at once.']} />
        <Note>An open preview is not a fixed offer. It is worked out again each time you open it and when you confirm.</Note>
      </Section>
      <Section id="pay" title="Paying an order" phrase="Paying">
        <p>Each order has a number that begins with ORD and a page in your account with its breakdown. There, the Pay button opens online payment through Razorpay, if it is set up on this site.</p>
        <p>To pay by bank transfer, {site.supportEmail ? <>write to <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a></> : <TextLink to="/contact">contact us</TextLink>} with the order number. When our team has recorded the transfer, the order counts as paid, exactly like an online payment.</p>
      </Section>
      <Section id="questions" title="Cancelling and refunds" phrase="refunds">
        <QuestionList items={[
          ['Can I cancel?', 'An unpaid order for an upload can be cancelled in your account. Only our team can cancel the order for the registration fee. The enrollments that came only from it are removed.'],
          ['Is a refund possible after payment?', <>Our team decides about refunds and can return all or part of an amount. <TextLink to="/contact">Write to us</TextLink> with the order number and the reason.{site.legal?.includes('/refunds') && <> The rules are in our <TextLink to="/refunds">refund policy</TextLink>.</>}</>],
          ['What happens to the certificates after a full refund?', 'Certificates that were not issued yet are no longer included. A certificate that was already issued stays valid unless our team revokes it. If nothing else was paid for, access to the course ends.'],
          ['Why does it say that no price is set?', 'A course or certificate type in your file has no price yet. You cannot confirm until our team has added one. Tell us which course it is.'],
        ]} />
      </Section>
    </InfoPage>
  );
}
