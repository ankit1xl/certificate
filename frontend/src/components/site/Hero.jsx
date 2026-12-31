import { ArrowRight } from 'lucide-react';
import { TextLink } from '@/components/ui';
import { Accented, Wave } from '.';
import { SamplePaper, Sprig } from './Miniatures';
import VerifyBar from './VerifyBar';

/** A sample certificate that rises once out of layered paper and is sealed. Without motion it is simply there. */
function Stage() {
  return (
    <div className="site-stage" aria-hidden>
      <Wave shape={0} tone="back" />
      <Sprig className="site-sprig-left" /><Sprig className="site-sprig-right" />
      <Wave shape={1} tone="middle" flip />
      <div className="site-rise">
        <SamplePaper />
      </div>
      <Wave shape={2} tone="front" />
      <Wave shape={1} />
    </div>
  );
}

export default function Hero() {
  return (
    <section className="site-hero">
      <div className="site-hero-text">
        <h1 className="site-display"><Accented text="Certificates that anyone can check" phrase="anyone can check" /></h1>
        <p>Learn, meet the requirements and earn a certificate with its own ID and QR code.</p>
        <VerifyBar />
        <div className="site-hero-links"><TextLink to="/courses">Browse courses<ArrowRight aria-hidden /></TextLink><TextLink to="/partners/register">Become a partner<ArrowRight aria-hidden /></TextLink></div>
      </div>
      <Stage />
    </section>
  );
}
