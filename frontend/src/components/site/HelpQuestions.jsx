import { Fragment } from 'react';
import { TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { helpGroups } from '@/pages/public/info/questions';
import { Section } from './info';
import { QuestionList } from './Questions';

/** Turns entries of questions.js into the list that opens one by one. from: names the help page an answer belongs to, for search results. */
export const HelpList = ({ items, from }) => (
  <QuestionList items={items.map((item) => [item.question, <Fragment key={item.id}>
    <p>{item.answer}</p>
    {(item.links.length > 0 || from) && <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1">{item.links.map(([to, label]) => <TextLink key={to} to={to}>{label}</TextLink>)}{from && <TextLink to={`${item.path}#${item.group}`}>{item.from}</TextLink>}</p>}
  </Fragment>])} />
);
/** One section for each group of questions of a help page. */
export function HelpSections({ path }) {
  const { site } = useSite();
  return helpGroups(path, site).map(({ id, title, items }) => <Section key={id} id={id} title={title}><HelpList items={items} /></Section>);
}
/** The end of every help page: what to write, so that one message is enough. */
export function HelpContact({ include }) {
  const { site } = useSite();
  return (
    <Section id="contact" title="Still stuck?" phrase="stuck" tone="tint">
      <p>Write to us through the <TextLink to="/contact">contact form</TextLink>{site.supportEmail && <> or to <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a></>}{site.supportPhone && <>, or call <a href={`tel:${site.supportPhone}`}>{site.supportPhone}</a></>}. {include} Never send your password.</p>
    </Section>
  );
}
