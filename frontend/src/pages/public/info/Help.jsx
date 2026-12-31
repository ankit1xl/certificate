import { Search } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HelpContact, HelpList } from '@/components/site/HelpQuestions';
import { Cards, InfoPage, LinkRows, Section } from '@/components/site/info';
import { Field, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { helpPages, searchHelp } from './questions';

const COMMON = ['link-expired', 'when-certificate', 'wrong-name', 'columns', 'when-pay', 'valid-means'];

export default function Help() {
  const { site } = useSite();
  const [params, setParams] = useSearchParams();
  const text = params.get('q') ?? '';
  const pages = useMemo(() => helpPages(site), [site]);
  const found = useMemo(() => searchHelp(pages, text), [pages, text]);
  const searching = /[\p{L}\p{N}]/u.test(text);
  const all = pages.flatMap((p) => p.groups.flatMap((g) => g.items.map((i) => ({ ...i, path: p.path, group: g.id, from: `${p.name}, ${g.title}` }))));
  return (
    <InfoPage path="/help" phrase="Help">
      <Section id="search" title="What would you like to know?" phrase="know">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative max-w-2xl">
          <Field label="Search the questions" type="search" autoComplete="off" maxLength={80} placeholder="For example: name, refund, QR code" value={text} onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true, preventScrollReset: true })} />
          <Search aria-hidden className="pointer-events-none absolute right-3 bottom-3 size-5 text-muted" />
        </form>
        <p role="status" className="text-muted">{searching ? (found.length ? `${found.length} ${found.length === 1 ? 'answer' : 'answers'} for “${text.trim()}”` : `No answer contains “${text.trim()}”.`) : `${all.length} questions with answers`}</p>
        {searching && found.length > 0 && <HelpList items={found} from />}
        {searching && !found.length && <p>Try a single word, or a different one, such as “payment” instead of “invoice”. You can also <TextLink to="/contact">ask us directly</TextLink>.</p>}
      </Section>
      <Section id="topics" title="Choose your situation" phrase="your situation">
        <Cards items={['/help/learners', '/help/partners', '/help/verification']} />
      </Section>
      <Section id="common" title="Good places to start">
        <HelpList items={COMMON.map((id) => all.find((i) => i.id === id))} from />
      </Section>
      <Section id="read" title="Explained in full" phrase="in full">
        <p>These pages explain one subject from beginning to end.</p>
        <LinkRows items={['/how-it-works', '/learning', '/online-exams', '/certificates', '/verification', '/partners/guide', '/partners/fees', '/security']} />
      </Section>
      <HelpContact include="Tell us what you were trying to do and what the page said." />
    </InfoPage>
  );
}
