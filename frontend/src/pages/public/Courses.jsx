import CourseCards from '@/components/CourseCards';
import { useTitle } from '@/lib/hooks';

export default function Courses() {
  useTitle('Courses');
  return <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><h1 className="mb-6 font-serif text-3xl font-semibold">Courses</h1><CourseCards /></div>;
}
