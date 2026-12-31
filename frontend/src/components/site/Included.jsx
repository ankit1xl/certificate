import { Check, Clock, Download, Mail, ShieldCheck, Share2 } from 'lucide-react';
import { SectionHead, Tile } from '.';
import { FakeCode } from './Miniatures';

const ROWS = [['Student 1', 'Completion'], ['Student 2', 'Completion'], ['Student 3', 'Attendance'], ['Student 4', 'Expert']];
const ANSWERS = ['Its verification page', 'A payment page', 'The list of courses'];
const KINDS = [
  ['attendance', 'Attendance', 'For attending the required share of the sessions.'],
  ['completion', 'Completion', 'For finishing the course and meeting its requirements.'],
  ['expert', 'Expert', 'For finishing the course and passing the expert exam.'],
];
const AFTER = [
  [Download, 'Download it', 'Learners keep the PDF in their account. Partners can download those of their own students together.'],
  [Share2, 'Add it to LinkedIn', 'Share the verification page, or add the certificate to a LinkedIn profile with its ID filled in.'],
  [Mail, 'Hear about it', 'Learners are emailed when a certificate is issued, replaced or revoked.'],
];

/** A drawing made of HTML with invented content. It says so, and screen readers skip it. */
const Sample = ({ className = '', children }) => <div aria-hidden className={`site-mini ${className}`}><span className="site-sample">Sample</span>{children}</div>;
const Words = ({ title, children }) => <div className="site-bento-words"><h3 className="font-serif">{title}</h3><p>{children}</p></div>;

export default function Included() {
  return (
    <section className="site-section site-width">
      <SectionHead eyebrow="What is included" title="From the student list to the checked certificate" phrase="checked certificate" />
      <div className="site-bento">
        <Tile className="site-bento-wide">
          <Words title="A whole group from one spreadsheet">Partners upload an Excel or CSV file. Rows with a problem are listed before anything is imported, and one payment covers the batch.</Words>
          <Sample className="site-batch">
            <table><thead><tr><th>Student Name</th><th>Certificate Type</th></tr></thead><tbody>{ROWS.map(([name, type]) => <tr key={name}><td>{name}</td><td>{type}</td></tr>)}</tbody></table>
            <div className="site-batch-out"><div /><div><small>{ROWS[0][1]}</small><b>{ROWS[0][0]}</b><i /></div><div /></div>
          </Sample>
        </Tile>
        <Tile>
          <Words title="A public check">Every certificate has its own ID and QR code. Both lead to the same page, open to anyone.</Words>
          <Sample className="site-scan"><FakeCode /><p><ShieldCheck />Genuine and currently valid</p></Sample>
        </Tile>
        <Tile>
          <Words title="Online exams">Timed, with a set pass mark. Answers are saved as you go, and the result appears when you finish.</Words>
          <Sample className="site-exam">
            <p className="site-exam-time"><Clock />24:10</p>
            <p className="font-semibold">What does the QR code on a certificate open?</p>
            <ul>{ANSWERS.map((answer, i) => <li key={answer} data-on={i === 0 || undefined}><span>{i === 0 && <Check />}</span>{answer}</li>)}</ul>
          </Sample>
        </Tile>
        <Tile className="site-bento-wide">
          <Words title="Three types of certificate">Each course page says which types the course offers and what is needed for each.</Words>
          <ul className="site-kinds">{KINDS.map(([key, name, text]) => <li key={key}><div aria-hidden className={`site-kind site-kind-${key}`}><i /><i /><i /></div><div><h4>{name}</h4><p>{text}</p></div></li>)}</ul>
        </Tile>
        <Tile as="ul" className="site-bento-full">{AFTER.map(([Icon, title, text]) => <li key={title}><Icon aria-hidden /><div><h3 className="font-serif">{title}</h3><p>{text}</p></div></li>)}</Tile>
      </div>
    </section>
  );
}
