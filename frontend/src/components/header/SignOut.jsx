// featureos:global-header@1.0.0
import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import Dialog from './Dialog';

export default function SignOutDialog({ onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const id = useId();
  const leave = async () => {
    setBusy(true);
    await logout();
    navigate('/login', { replace: true, state: null }); // the next person must not land on this person's page
  };
  return (
    <Dialog role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} onClose={onClose} className="fixed inset-0 m-auto h-fit w-[min(400px,calc(100vw-32px))] rounded-2xl p-0">
      <div className="p-5.5">
        <h2 id={`${id}-title`} className="text-lg font-semibold">Sign out?</h2>
        <p id={`${id}-text`} className="mt-1.5 text-muted">You will need your email and password to get back in.</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button autoFocus variant="secondary" onClick={onClose}>Stay signed in</Button>
          <button type="button" disabled={busy} aria-busy={busy || undefined} onClick={leave} className="inline-flex min-h-11 items-center rounded-md bg-bad px-4 font-semibold text-on-bad hover:opacity-90 disabled:opacity-55">{busy ? 'Signing out' : 'Sign out'}</button>
        </div>
      </div>
    </Dialog>
  );
}
