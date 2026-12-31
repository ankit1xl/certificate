import PageBanner from '@/components/site/PageBanner';
import { Button } from '@/components/ui';
import { useTitle } from '@/lib/hooks';

export default function NotFound() {
  useTitle('Page not found');
  return <><meta name="robots" content="noindex" /><PageBanner title="Page not found" text="The address may be wrong or the page may have moved."><Button to="/">Go to the home page</Button><Button to="/verify" variant="secondary">Verify a certificate</Button></PageBanner></>;
}
