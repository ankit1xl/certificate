import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Field } from '@/components/ui';

/** The field for a certificate ID that leads to the verification page. */
export default function VerifyBar({ action = 'Verify certificate' }) {
  const navigate = useNavigate();
  const [id, setId] = useState('');
  return (
    <form className="site-verify" onSubmit={(e) => { e.preventDefault(); if (id.trim()) navigate(`/verify/${encodeURIComponent(id.trim())}`, { state: { manual: true } }); }}>
      <Field label="Certificate ID" placeholder="CERT-2026-XXXXXXXX" maxLength={40} autoCapitalize="characters" autoComplete="off" required value={id} onChange={(e) => setId(e.target.value)} className="min-w-0 flex-1" />
      <Button type="submit">{action}</Button>
    </form>
  );
}
