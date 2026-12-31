/** The legal pages an administrator can switch on. site.legal holds the addresses that are on. */
export const LEGAL = { '/privacy': ['Privacy', 'Privacy policy', 'Which personal data this website stores, why, and who can see it.'], '/terms': ['Terms', 'Terms of use', 'The rules for accounts, courses, exams and certificates on this website.'], '/refunds': ['Refunds', 'Refunds and cancellations', 'When an order can be cancelled or refunded, and how a refund is made.'] };
export const legalLinks = (site) => (site.legal ?? []).filter((path) => LEGAL[path]).map((path) => [path, LEGAL[path][0]]);
