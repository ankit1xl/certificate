import { useLayoutEffect } from 'react';

/** Summary, address and preview tags in the head of public pages. Runs before useTitle, which then puts in the title and the page's own summary. */
export function usePreview({ pathname, name, description }) {
  useLayoutEffect(() => {
    const url = window.location.origin + (pathname.replace(/\/+$/, '') || '/');
    const tag = (type, attributes) => { const el = document.createElement(type); for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v); return el; };
    const tags = [
      tag('meta', { name: 'description', content: description }), tag('link', { rel: 'canonical', href: url }),
      ...Object.entries({ 'og:title': document.title, 'og:description': description, 'og:url': url, 'og:type': 'website', 'og:site_name': '' }).map(([property, content]) => tag('meta', { property, content })),
    ];
    document.head.append(...tags);
    return () => tags.forEach((t) => t.remove());
  }, [pathname, description]);
  // Apart, because the name arrives later and must not undo what the page has put in.
  useLayoutEffect(() => { document.head.querySelector('meta[property="og:site_name"]').content = name; }, [name, pathname, description]);
}
