import CertificateCard from '@/components/CertificateCard';
import { Button, Card, Empty, Loaded, PageHeader } from '@/components/ui';
import { useApi, useTitle } from '@/lib/hooks';

export default function Certificates() {
  const query = useApi('/students/certificates');
  useTitle('My certificates');
  return <><PageHeader title="My certificates" /><Loaded query={query}>{(list) => (list.length ? <div className="grid gap-5 lg:grid-cols-2">{list.map((c) => <CertificateCard key={c._id} cert={c} />)}</div> : <Card><Empty title="No certificates yet" text="Each course page shows what is left to do for its certificates."><Button variant="secondary" to="/student/courses">See my courses</Button></Empty></Card>)}</Loaded></>;
}
