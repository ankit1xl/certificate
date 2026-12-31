// featureos:table-standard-format1@1.8.2
import { BadgeCheck, CalendarClock, CircleUser, Flag, Inbox, ListChecks, Mail, PanelRightOpen, ThumbsUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import { Button, Confirm, Details, Field, FormError, Loaded, Modal, PageHeader, Stat, StatStrip, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { dateTime, inputDate, number } from '@/lib/format';
import { useAction, useApi, useTitle } from '@/lib/hooks';
import { ENQUIRY, options, STATUS } from '@/lib/labels';

function Editor({ lead, staff, manage, onSaved, onDelete }) {
  const { run, busy } = useAction();
  const start = { status: lead.status, priority: lead.priority, assignedTo: lead.assignedTo?._id ?? '', followUpAt: inputDate(lead.followUpAt) };
  const [form, setForm] = useState(start);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const field = (k) => ({ value: form[k], disabled: !manage, onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  const changes = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== start[k]));
  const save = async (e) => { e.preventDefault(); const r = await run(() => api.put(`/admin/leads/${lead._id}`, { ...changes, ...(note.trim() && { note }) })); if (r.ok) onSaved(); else setError(r.error); };
  return (
    <div className="space-y-6">
      <Details items={[['Email', <a key="e" className="font-semibold text-primary hover:underline" href={`mailto:${lead.email}`}>{lead.email}</a>], ['Phone', lead.phone && <a key="p" className="font-semibold text-primary hover:underline" href={`tel:${lead.phone}`}>{lead.phone}</a>], ['Organization', lead.organization], ['Enquiry', ENQUIRY[lead.enquiryType]], ['Source', lead.source], ['Course', lead.course?.title], ['Received', dateTime(lead.createdAt)], ['Last updated', dateTime(lead.updatedAt)]]} />
      {lead.message && <div><p className="text-sm text-muted">Message</p><p className="mt-1 break-words whitespace-pre-line">{lead.message}</p></div>}
      <form onSubmit={save} className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
        <Field label="Status" as="select" options={options(STATUS.lead)} {...field('status')} /><Field label="Priority" as="select" options={options(STATUS.priority)} {...field('priority')} /><Field label="Assigned to" as="select" placeholder="Nobody" options={staff.map((s) => ({ value: s._id, label: s.name }))} {...field('assignedTo')} /><Field label="Follow-up date" type="date" {...field('followUpAt')} />
        {manage && <><Field label="Add a note" as="textarea" rows={3} optional maxLength={2000} className="sm:col-span-2" value={note} onChange={(e) => setNote(e.target.value)} /><div className="sm:col-span-2"><FormError error={error} /></div><div className="flex justify-between sm:col-span-2"><Button type="submit" busy={busy} disabled={!Object.keys(changes).length && !note.trim()}>Save changes</Button><Button variant="danger" onClick={onDelete}>Delete lead</Button></div></>}
      </form>
      {lead.notes.length > 0 && <section><h3 className="mb-2 font-semibold">Notes</h3><ul className="space-y-3">{lead.notes.toReversed().map((n) => <li key={n._id} className="rounded-md bg-sunken p-3"><p className="break-words whitespace-pre-line">{n.text}</p><p className="mt-1 text-sm text-muted">{n.byName}, {dateTime(n.at)}</p></li>)}</ul></section>}
      <section><h3 className="mb-2 font-semibold">History</h3><ul className="space-y-2">{lead.history.toReversed().map((h, i) => <li key={`${h.at}${i}`}>{h.change} <span className="text-sm text-muted">{h.byName}, {dateTime(h.at)}</span></li>)}</ul></section>
    </div>
  );
}
const update = (body) => (l, choice) => api.put(`/admin/leads/${l._id}`, body(choice));
export default function Leads() {
  const table = useRef(null);
  const stats = useApi('/admin/leads/analytics');
  const staff = useApi('/admin/leads/assignees');
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const lead = useApi(openId ? `/admin/leads/${openId}` : null);
  const { can } = useAuth();
  const { run, busy } = useAction();
  const [deleting, setDeleting] = useState(false);
  const manage = can('leads.manage');
  useTitle('CRM / Leads');
  const show = (id) => setParams((p) => { const n = new URLSearchParams(p); if (id) n.set('open', id); else n.delete('open'); return n; });
  // The same leads the figure counts: a follow-up date up to today, and not finished.
  const now = new Date();
  const due = JSON.stringify({ match: 'all', conditions: [{ field: 'followUpAt', op: 'before', value: inputDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)) }, { field: 'status', op: 'not_in', value: ['converted', 'closed', 'not_interested'] }] });
  const refresh = () => { lead.reload(); table.current.reload(); stats.reload(); };
  const count = (k) => stats.data?.byStatus.find((s) => s._id === k)?.value ?? 0;
  const people = (staff.data ?? []).map((s) => ({ value: s._id, label: s.name }));
  return (
    <><PageHeader title="CRM / Leads" text="Every form on the website arrives here." />
      {stats.data && <StatStrip><Stat icon={Inbox} label="New" value={number(count('new'))} to="/admin/leads?status=new" /><Stat icon={CalendarClock} label="Follow-ups due" value={number(stats.data.dueFollowUps)} to={`/admin/leads?filter=${encodeURIComponent(due)}`} /><Stat icon={ThumbsUp} label="Interested" value={number(count('interested'))} to="/admin/leads?status=interested" /><Stat icon={BadgeCheck} label="Converted" value={number(count('converted'))} to="/admin/leads?status=converted" /></StatStrip>}
      <DataTable ref={table} onChanged={stats.reload} source="admin-leads" name="Leads" url="/admin/leads" empty={{ title: 'No leads yet', text: 'Enquiries from the website appear here as soon as they are sent.' }}
        quickFilters={[
          { name: 'source', label: 'Source', link: true, options: (stats.data?.sources ?? []).map((s) => ({ value: s, label: s })) }, { name: 'assignedTo', label: 'Assigned to', link: true, options: people }, { name: 'status', label: 'Status', link: true, options: options(STATUS.lead) }, { name: 'from', label: 'Received from', type: 'date', link: true }, { name: 'to', label: 'Received to', type: 'date', link: true },
        ]}
        columns={[
          { key: 'name', label: 'Name', locked: true, pinned: true, fill: true, cell: (l) => <div className="min-w-40"><button type="button" className="text-left font-semibold text-primary hover:underline" onClick={() => show(l._id)}>{l.name}</button><div className="text-sm text-muted">{l.email}</div></div> },
          { key: 'email', label: 'Email', hidden: true }, { key: 'phone', label: 'Phone', hidden: true }, { key: 'organization', label: 'Organization', hidden: true }, { key: 'enquiryType', label: 'Enquiry', options: options(ENQUIRY), cell: (l) => <Two a={ENQUIRY[l.enquiryType]} b={l.course?.title ?? l.source} /> },
          { key: 'source', label: 'Source', hidden: true }, { key: 'course', label: 'Course', hidden: true, value: (l) => l.course?.title }, { key: 'message', label: 'Message', hidden: true, cell: (l) => l.message && <span className="line-clamp-3 min-w-56 whitespace-normal">{l.message}</span> },
          { key: 'createdAt', label: 'Received', type: 'date' }, { key: 'assignedTo', label: 'Assigned to', value: (l) => l.assignedTo?.name }, { key: 'followUpAt', label: 'Follow-up', type: 'date' }, { key: 'convertedAt', label: 'Converted', type: 'date', hidden: true }, { key: 'priority', label: 'Priority', status: STATUS.priority }, { key: 'status', label: 'Status', status: STATUS.lead },
        ]}
        rowActions={[{ key: 'open', label: 'Open lead', icon: PanelRightOpen, onSelect: (l) => show(l._id) }, { key: 'mail', label: 'Send email', icon: Mail, onSelect: (l) => { location.href = `mailto:${l.email}`; } }]}
        bulkActions={manage ? [
          { key: 'assign', label: 'Assign', icon: CircleUser, choice: { label: 'Assign to', options: [...people, { value: 'nobody', label: 'Nobody' }] }, skip: (l, c) => (l.assignedTo?._id ?? 'nobody') === c && 'already assigned that way', run: update((c) => ({ assignedTo: c === 'nobody' ? null : c })) },
          { key: 'status', label: 'Change status', icon: ListChecks, choice: { label: 'New status', options: options(STATUS.lead) }, skip: (l, c) => l.status === c && 'already have this status', run: update((c) => ({ status: c })) },
          { key: 'priority', label: 'Change priority', icon: Flag, choice: { label: 'New priority', options: options(STATUS.priority) }, skip: (l, c) => l.priority === c && 'already have this priority', run: update((c) => ({ priority: c })) },
        ] : []} />
      {openId && !deleting && <Modal wide title={lead.data?._id === openId ? lead.data.name : 'Lead'} onClose={() => show(null)}><Loaded query={lead} rows={2}>{(l) => <Editor key={l._id + l.updatedAt} lead={l} staff={staff.data ?? []} manage={manage} onSaved={refresh} onDelete={() => setDeleting(true)} />}</Loaded></Modal>}
      {deleting && <Confirm danger title={`Delete the lead from ${lead.data?.name}?`} text="It is removed from the CRM and from reports." action="Delete lead" busy={busy} onClose={() => setDeleting(false)} onConfirm={async () => { const r = await run(() => api.delete(`/admin/leads/${openId}`)); if (r.ok) { show(null); table.current.reload(); stats.reload(); } return r.ok; }} />}</>
  );
}
