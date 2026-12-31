import { SamplePaper } from '@/components/site/Miniatures';
import { QuestionList } from '@/components/site/Questions';
import { Checklist, Compare, Figure, InfoPage, Note, Section, Split, Steps } from '@/components/site/info';
import { Button, TextLink } from '@/components/ui';

export default function SolutionsWorkshops() {
  return (
    <InfoPage path="/solutions/workshops" phrase="events" related={['/certificates/attendance', '/partners/bulk-certificates', '/partners/fees', '/certificates/sample']}
      actions={<><Button to="/contact?type=partner">Tell us about your event</Button><Button to="/certificates/attendance" variant="secondary">The attendance certificate</Button></>}>
      <Section id="idea" title="Proof of having been there" phrase="been there">
        <Split figure={<Figure label={null} caption="An attendance certificate names the participant, the event and the issue date. The code leads to its public check page."><SamplePaper type="attendance" /></Figure>}>
          <p>A workshop needs no online lessons and no exam. What counts is who came. The attendance certificate is made for that: it depends only on how many of the sessions a participant attended.</p>
          <p>On the platform an event is a course with sessions. A half-day workshop has one session; a conference or a training week can count each block or day as a session.</p>
        </Split>
      </Section>
      <Section id="when" title="Before, during and after" phrase="after">
        <Steps items={[
          { title: 'Well before: tell us about the event', text: 'We need the title as it should appear on the certificate, the number of sessions, and the share that must be attended. Our team sets it up as a course. It must be published before participants can be uploaded, and then its title also appears on our public courses page.' },
          { title: 'When registration closes: upload the participants', text: 'As a partner, you list name, email, course code and the type Attendance, one row for each person. Confirm the list and pay for the order.' },
          { title: 'At the event: keep a list for each session', text: 'A signature sheet or a scan at the door both work. The platform does not take attendance itself; it needs the number of sessions for each person.' },
          { title: 'Afterwards: send the list to our team', text: 'We enter the sessions. Once the order is paid and a participant reaches the required share, the certificate can be issued. Normally this happens at that moment, together with an email to the participant.' },
        ]} />
      </Section>
      <Section id="share" title="How the share is worked out" phrase="share" tone="sheet">
        <p>Sessions attended divided by all sessions, rounded to a whole percentage. If the event requires 75%, this is what it means:</p>
        <Compare caption="Examples with a required attendance of 75%" columns={['Event', 'Attended', 'Share', 'Certificate']} rows={[
          ['One session', '1 of 1', '100%', true], ['Two half-days', '1 of 2', '50%', false], ['Four blocks', '3 of 4', '75%', true], ['Five days, two missed', '3 of 5', '60%', false], ['Five days, one missed', '4 of 5', '80%', true],
        ]} />
        <p>The required share is chosen for each course, so 75% is only an example here. With two sessions, any requirement above 50% means that both must be attended.</p>
      </Section>
      <Section id="walk-in" title="People who come without registering" phrase="without registering">
        <p>Collect their name and email address at the door and put them in a second file after the event. They can get the same certificate, because the date of the upload has no influence on attendance.</p>
        <Note title="Registered, but did not come">The price is based on the rows you confirm, whether or not a certificate follows. If you expect many absences, upload the list after the event.</Note>
      </Section>
      <Section id="ready" title="What we need from you" phrase="need from you">
        <Checklist items={['The final title of the event. A later change does not alter certificates that are already issued.', 'The number of sessions and the share that is required.', 'One email address for each participant. Two people cannot share one.', 'Names spelled as they should be printed.', 'After the event: the number of sessions each person attended.']} />
      </Section>
      <Section id="questions" title="Questions from organisers">
        <QuestionList items={[
          ['Can we add material for participants?', 'Yes. The course can also contain texts, links and videos, for example a link to the slides. They do not affect the attendance certificate.'],
          ['Can speakers receive a certificate too?', <>Not as a separate type. There are three: attendance, completion and expert. <TextLink to="/certificates">Compare them</TextLink></>],
          ['Which date is printed?', 'The day the certificate is issued, not the day of the event. If the event date matters, include it in the title.'],
          ['Do participants need to sign in?', 'Only to download or share the certificate. Anyone who has its ID can check it without an account.'],
        ]} />
      </Section>
    </InfoPage>
  );
}
