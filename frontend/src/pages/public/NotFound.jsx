import { Button, Empty } from '@/components/ui';
import { useTitle } from '@/lib/hooks';

export default function NotFound() {
  useTitle('Page not found');
  return <div className="py-16"><Empty title="Page not found" text="The address may be wrong or the page may have moved."><Button to="/">Go to the home page</Button></Empty></div>;
}
