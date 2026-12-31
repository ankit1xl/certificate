import CourseCards from '@/components/CourseCards';
import { Accented, Scene, SectionHead, Wave } from '@/components/site';
import Audience from '@/components/site/Audience';
import Hero from '@/components/site/Hero';
import Included from '@/components/site/Included';
import Journey from '@/components/site/Journey';
import Questions from '@/components/site/Questions';
import Trust from '@/components/site/Trust';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { useTitle } from '@/lib/hooks';

export default function Home() {
  const { site } = useSite();
  const open = site.allowStudentRegistration;
  useTitle(site.organizationName);
  return (
    <>
      <Hero />
      <Audience />
      <Journey />
      <div className="site-band">
        <Wave shape={1} tone="sheet" />
        <section className="site-width">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4"><SectionHead eyebrow="Courses" title="Open courses" phrase="courses" /><TextLink to="/courses" className="inline-flex min-h-11 items-center">All courses</TextLink></div>
          <CourseCards limit={3} />
        </section>
        <Wave shape={0} flip />
      </div>
      <Included />
      <Trust />
      <Questions />
      <section className="site-closing">
        <Scene name="closing" />
        <div className="site-width"><div>
          <h2 className="site-display text-[clamp(2.25rem,4.6vw,3.75rem)]"><Accented text="Find a course and earn your certificate" phrase="earn your certificate" /></h2>
          <p className="mt-4 text-lg">{open ? 'Create an account, or look through the courses first.' : 'Look through the courses, or ask us how to enroll.'}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {open && <Button to="/register" className="site-btn-lg">Create account</Button>}
            <Button to="/courses" variant={open ? 'secondary' : 'primary'} className="site-btn-lg">Browse courses</Button>
            {!open && <Button to="/contact" variant="secondary" className="site-btn-lg">Contact us</Button>}
          </div>
        </div></div>
      </section>
    </>
  );
}
