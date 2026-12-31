import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CourseCards from '@/components/CourseCards';
import { Button, Card, Field, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { useTitle } from '@/lib/hooks';

/** Fine interlaced lines, as printed on real certificates. */
function Guilloche() {
  const wave = (phase, amp) => Array.from({ length: 121 }, (_, i) => `${i ? 'L' : 'M'}${i * 10} ${(150 + amp * Math.sin(i / 7 + phase) * Math.cos(i / 23)).toFixed(1)}`).join('');
  return <svg aria-hidden viewBox="0 0 1200 300" preserveAspectRatio="none" className="absolute inset-0 size-full text-primary opacity-15">{Array.from({ length: 14 }, (_, i) => <path key={i} d={wave(i * 0.22, 60 + i * 6)} fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}</svg>;
}

export default function Home() {
  const { site } = useSite();
  const navigate = useNavigate();
  const [id, setId] = useState('');
  useTitle(site.organizationName);
  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-surface">
        <Guilloche />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:py-20">
          <div>
            <h1 className="font-serif text-4xl leading-tight font-semibold sm:text-5xl">Courses that end in a certificate anyone can check</h1>
            <p className="mt-5 max-w-xl text-lg text-muted">Learn, take the exam and earn a certificate with its own ID and QR code. Employers can confirm it here in seconds.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Button to="/courses">Browse courses</Button><Button variant="secondary" to="/partners/register">Register as a partner</Button></div>
          </div>
          <Card title="Verify a certificate" className="shadow-sm">
            <form onSubmit={(e) => { e.preventDefault(); if (id.trim()) navigate(`/verify/${encodeURIComponent(id.trim())}`, { state: { manual: true } }); }} className="space-y-4">
              <Field label="Certificate ID" placeholder="CERT-2026-XXXXXXXX" maxLength={40} autoCapitalize="characters" required value={id} onChange={(e) => setId(e.target.value)} hint="Printed under the QR code. You can also scan the code with a phone camera." />
              <Button type="submit" className="w-full">Verify certificate</Button>
            </form>
          </Card>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-6 flex items-end justify-between"><h2 className="font-serif text-3xl font-semibold">Courses</h2><TextLink to="/courses">All courses</TextLink></div>
        <CourseCards limit={3} />
      </section>
      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div><h2 className="font-serif text-3xl font-semibold">Certify a whole group</h2><p className="mt-4 max-w-lg text-muted">Colleges, training centres and employers can upload their students from a spreadsheet, pay once for the batch and download every certificate from one place.</p></div>
          <div className="flex flex-wrap items-center gap-3 lg:justify-end"><Button to="/partners/register">Register as a partner</Button><Button variant="secondary" to="/contact?type=demo">Request a demo</Button></div>
        </div>
      </section>
    </>
  );
}
