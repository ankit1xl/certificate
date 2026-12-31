import { Building2, GraduationCap, Mail, PhoneCall, ShieldCheck } from 'lucide-react';
import { infoPage, PAGES } from '@/pages/public/info/pages';

const of = (group) => PAGES.filter((p) => p.group === group);
const pick = (...paths) => paths.map(infoPage);
/** Pages that are not in the registry but belong in the menu. */
const OWN = {
  courses: { path: '/courses', name: 'All courses', menu: 'What you can learn here', icon: GraduationCap },
  register: { path: '/partners/register', name: 'Register as a partner', menu: 'For colleges, training centres and companies', icon: Building2 },
  verify: { path: '/verify', name: 'Check a certificate', menu: 'Enter an ID and see the result', icon: ShieldCheck },
  contact: { path: '/contact', name: 'Contact', menu: 'Write to our team', icon: Mail },
  demo: { path: '/contact?type=demo', name: 'Request a demo', menu: 'See the platform with someone from our team', icon: PhoneCall },
};

/** The main menu: name, base addresses that belong to it, and columns of links. Panels are drawn in SiteMenu.jsx. */
export const MENU = [
  { key: 'courses', name: 'Courses', columns: [['Learning', of('Learn')]] },
  { key: 'certificates', name: 'Certificates', columns: [['The certificates', pick('/certificates', '/certificates/attendance', '/certificates/completion', '/certificates/expert')], ['Your certificate', pick('/certificates/sample', '/certificates/id-and-qr-code', '/certificates/corrections', '/certificates/share')], ['Checking', of('Verify')]] },
  { key: 'solutions', name: 'Solutions', columns: [['For people and schools', pick('/solutions/learners', '/solutions/colleges', '/solutions/training-centres')], ['For work and events', pick('/solutions/companies', '/solutions/workshops')]] },
  { key: 'partners', name: 'Partners', columns: [['Partner programme', pick('/partners', '/partners/bulk-certificates', '/partners/fees')], ['Get started', [...pick('/partners/guide'), OWN.register, OWN.demo]]] },
  { key: 'help', name: 'Help', columns: [['Answers', of('Help')], ['About us', [infoPage('/about'), OWN.contact]]] },
];
/** Which part of the menu an address belongs to. */
export const sectionOf = (pathname) => (pathname.startsWith('/courses') ? 'courses' : MENU.find((m) => m.columns.some(([, links]) => links.some((l) => l.path === pathname)))?.key);

export const FOOTER = [
  ['Learn', [OWN.courses, ...of('Learn')]],
  ['Certificates', of('Certificates')],
  ['Checking', [OWN.verify, ...of('Verify')]],
  ['Solutions', of('Solutions')],
  ['Partners', [...of('Partners'), OWN.register, OWN.demo]],
  ['Help', [...of('Help'), infoPage('/about'), OWN.contact]],
];
