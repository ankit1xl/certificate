import CourseCards from '@/components/CourseCards';
import PageBanner from '@/components/site/PageBanner';
import { useTitle } from '@/lib/hooks';

export default function Courses() {
  useTitle('Courses');
  return <><PageBanner title="Courses" text="Open a course to see what it covers and which certificates you can earn." /><div className="site-width site-body"><CourseCards /></div></>;
}
