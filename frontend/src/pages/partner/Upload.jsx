// featureos:table-standard-format1@1.8.2
import { Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import { Badge, Button, Card, FormError, PageHeader, TextLink, Two } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { api, download } from '@/lib/api';
import { useAction, useTitle } from '@/lib/hooks';
import { CERT_TYPE, options } from '@/lib/labels';

export default function Upload() {
  const { run, busy } = useAction();
  const { maxUploadMb } = useSite().site;
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState(null);
  useTitle('Upload students');
  const choose = (f) => { setError(null); if (f && !/\.(xlsx|xls|csv)$/i.test(f.name)) { setFile(null); setError(new Error('Choose an .xlsx, .xls or .csv file')); } else if (f && maxUploadMb && f.size > maxUploadMb * 1024 * 1024) { setFile(null); setError(new Error(`This file is too large. The limit is ${maxUploadMb} MB. Split it into smaller files.`)); } else setFile(f ?? null); };
  const send = async () => {
    const r = await run(() => api.upload('/partners/upload-excel', file), { name: 'send' });
    if (r.ok) navigate(`/partner/uploads/${r.data.upload._id}`); else setError(r.error);
  };
  return (
    <><PageHeader title="Upload students" text="Check the file first, then confirm. Nothing is saved or charged until you confirm." />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card title="Student file">
          <ol className="mb-5 list-decimal space-y-1.5 pl-5"><li>Download the template and add one row per student and certificate.</li><li>Upload the file to see a preview with any problems.</li><li>Confirm the import and pay for the batch.</li></ol>
          <Button variant="secondary" icon={Download} busy={busy === 'template'} onClick={() => run(() => download('/partners/upload-template', 'student-upload-template.xlsx'), { name: 'template' })}>Download template</Button>
          <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}
            className={`mt-5 flex cursor-pointer flex-col items-center rounded-lg border-2 border-dashed px-4 py-10 text-center focus-within:outline-2 focus-within:outline-primary ${over ? 'border-primary bg-primary-soft' : 'border-field hover:bg-sunken'}`}>
            <FileSpreadsheet className="mb-3 size-8 text-primary" aria-hidden /><span className="font-semibold break-all">{file ? file.name : 'Choose a file or drop it here'}</span><span className="mt-1 text-sm text-muted">{file ? `${Math.max(1, Math.round(file.size / 1024))} KB. Choose again to replace it.` : 'Excel (.xlsx, .xls) or CSV'}</span>
            <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => { choose(e.target.files[0]); e.target.value = ''; }} />
          </label>
          <div className="mt-5 space-y-4"><FormError error={error} />{error?.code === 'DUPLICATE_UPLOAD' && error.details?.uploadId && <TextLink to={`/partner/uploads/${error.details.uploadId}`}>Open the earlier upload</TextLink>}<div><Button disabled={!file} busy={busy === 'send'} onClick={send}>Check file</Button></div></div>
        </Card>
        <div className="min-w-0 self-start"><DataTable title="Courses you can use" name="Courses" url="/partners/courses" source="partner-courses" defaultLimit={10} empty={{ title: 'No courses are open to you', text: 'Contact the administrator.' }} columns={[
          { key: 'title', label: 'Course', locked: true, fill: true, cell: (c) => <><Two a={c.title} b={`Code: ${c.code}`} /><span className="mt-1.5 flex flex-wrap gap-1">{c.certificateTypes.map((t) => <Badge key={t}>{CERT_TYPE[t]}</Badge>)}</span></> }, { key: 'code', label: 'Code', hidden: true }, { key: 'certificateTypes', label: 'Certificates', type: 'enum', options: options(CERT_TYPE), hidden: true, sortable: false },
        ]} /></div>
      </div></>
  );
}
