// featureos:table-standard-format1@1.8.2
import { CreditCard, ReceiptIndianRupee } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import PriceBreakdown from '@/components/PriceBreakdown';
import DataTable from '@/components/table/DataTable';
import { useCrumb } from '@/components/header/crumbs';
import { Button, Card, Confirm, Details, Field, FormError, Loaded, Modal, PageHeader, Status, TextLink } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { useAction, useApi, useTitle } from '@/lib/hooks';
import { PAY_METHOD, PURPOSE, STATUS } from '@/lib/labels';

function Refund({ payment: p, onClose, onSaved }) {
  const left = p.amount - p.refundedAmount;
  const { run, busy } = useAction();
  const [amount, setAmount] = useState(String(left / 100));
  const [reason, setReason] = useState('');
  const minor = Math.round(Number(amount) * 100);
  const problem = !(minor > 0) ? 'Enter an amount' : minor > left ? `At most ${money(left)} can be refunded` : null;
  return <Modal title={`Refund ${p.orderRef}`} onClose={onClose}><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (!problem && (await run(() => api.post(`/admin/payments/${p._id}/refund`, { amount: minor, reason }))).ok) { onSaved(); onClose(); } }}>
    <Field label="Amount in rupees" type="number" min={0.01} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && problem} /><Field label="Reason" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
    <p className="text-sm text-muted">{p.method === 'razorpay' ? 'The money is sent back through Razorpay.' : 'This records the refund. Return the money to the partner yourself.'} {minor === left && 'A full refund ends the students\' access. Certificates already issued stay valid unless you revoke them.'}</p>
    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" disabled={Boolean(problem)} busy={busy}>Refund {problem ? '' : money(minor)}</Button></div></form></Modal>;
}
export default function PaymentDetail() {
  const { id } = useParams();
  const query = useApi(`/admin/payments/${id}`);
  const { can } = useAuth();
  const { run, busy } = useAction();
  const [dialog, setDialog] = useState(null);
  const manage = can('payments.manage');
  useTitle('Payment');
  useCrumb(query.data?.orderRef);
  const act = (path, body) => async () => { const r = await run(() => api.post(`/admin/payments/${id}/${path}`, body)); if (r.ok) query.reload(); return r.ok; };
  return <Loaded query={query}>{(p) => {
    const open = ['pending', 'initiated', 'failed'].includes(p.status);
    return (
      <>
        <PageHeader title={`Order ${p.orderRef}`} text={PURPOSE[p.purpose]} back={{ to: '/admin/payments', label: 'Payments' }}>
          {manage && open && <><Button variant="danger" onClick={() => setDialog('cancel')}>{p.upload ? 'Cancel order' : 'Waive fee'}</Button><Button onClick={() => setDialog('offline')}>Record payment</Button></>}{manage && ['successful', 'partially_refunded'].includes(p.status) && p.amount > 0 && <Button variant="danger" onClick={() => setDialog('refund')}>Refund</Button>}
        </PageHeader>
        {p.needsReview && <div className="mb-6"><FormError error={{ message: p.needsReview }} /></div>}
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <Card icon={CreditCard} title="Payment" action={<Status of={STATUS.payment} value={p.status} />}><Details items={[['Partner', <TextLink key="p" to={`/admin/partners/${p.partner?._id}`}>{p.partner?.organizationName}</TextLink>], ['File', p.upload?.originalName], ['Amount', money(p.amount)], ['Refunded', money(p.refundedAmount)], ['Created', dateTime(p.createdAt)], ['Paid', dateTime(p.paidAt)], ['Method', p.paidAt ? PAY_METHOD[p.method] : null], ['Reference', p.gatewayPaymentId ?? p.offlineReference], ['Razorpay order', p.gatewayOrderId], p.failureReason && ['Failure reason', p.failureReason]]} /></Card>
          <Card icon={ReceiptIndianRupee} title="Breakdown at order time"><PriceBreakdown quote={p.pricingSnapshot} /></Card>
          {p.refunds.length > 0 && <div className="min-w-0 xl:col-span-2"><DataTable title="Refunds" name="Refunds" key={p.refundedAmount} url={`/admin/payments/${id}/refunds`} source="admin-payment-refunds" params={{ payment: id }} rowName={(r) => `refund of ${money(r.amount)}`} columns={[{ key: 'at', label: 'Date', type: 'datetime', locked: true }, { key: 'reason', label: 'Reason', fill: true }, { key: 'by', label: 'Recorded by', hidden: true, value: (r) => r.by?.name }, { key: 'gatewayRefundId', label: 'Refund ID', hidden: true }, { key: 'amount', label: 'Amount', type: 'money' }]} /></div>}
        </div>
        {dialog === 'refund' && <Refund payment={p} onClose={() => setDialog(null)} onSaved={query.reload} />}
        {dialog === 'offline' && <Confirm title={`Record ${money(p.amount)} as paid?`} text="Use this only after you have received the money, for example by bank transfer. Students get access immediately." reasonLabel="Payment reference" action="Record payment" busy={busy} onClose={() => setDialog(null)} onConfirm={(reference) => act('offline', { reference })()} />}
        {dialog === 'cancel' && <Confirm danger title={p.upload ? `Cancel order ${p.orderRef}?` : 'Waive the registration fee?'} text={p.upload ? 'The students in this upload are removed. The partner can upload the file again.' : 'The partner can import students without paying this fee.'} action={p.upload ? 'Cancel order' : 'Waive fee'} busy={busy} onClose={() => setDialog(null)} onConfirm={act('cancel')} />}
      </>
    );
  }}</Loaded>;
}
