import { Moon, Sun } from 'lucide-react';
import { IconButton } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

/** Visitors choose between light and dark. The other display settings belong to people who are signed in. */
export default function ThemeButton() {
  const { display, setDisplay } = useSite();
  const next = display.theme === 'dark' ? 'light' : 'dark';
  return <IconButton label={`Switch to ${next} mode`} icon={next === 'dark' ? Moon : Sun} onClick={() => setDisplay({ theme: next })} />;
}
