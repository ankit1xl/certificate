import { Card } from '@/components/ui';
import { useTitle } from '@/lib/hooks';

export default function AuthPage({ title, text, children, footer, wide }) {
  useTitle(title);
  return <div className={`mx-auto px-4 py-12 ${wide ? 'max-w-2xl' : 'max-w-md'}`}><h1 className="font-serif text-3xl font-semibold">{title}</h1>{text && <p className="mt-2 text-muted">{text}</p>}<Card className="mt-6">{children}</Card>{footer && <p className="mt-5 text-muted">{footer}</p>}</div>;
}
export const Sent = ({ title, text }) => <div role="status"><p className="font-semibold">{title}</p><p className="mt-1 text-muted">{text}</p></div>;
