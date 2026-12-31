import { useState } from 'react';
import { useParams } from 'react-router-dom';
import PriceBreakdown from '@/components/PriceBreakdown';
import { useCrumb } from '@/components/header/crumbs';
import { Button, Card, Confirm, Details, Loaded, PageHeader, Status, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { api } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { useAction, useApi, useTitle } from '@/lib/hooks';
import { PAY_METHOD, PURPOSE, STATUS } from '@/lib/labels';
import { openCheckout } from '@/lib/razorpay';

export default function PaymentDetail() {
  const { id } = useParams();
  const query = useApi(`/partners/payments/${id}`);
  const { site } = useSite();
  const { run, busy } = useAction();
  const [cancelling, setCancelling] = useState(false);
  useTitle('Payment');
  useCrumb(query.data?.orderRef);
  const pay = async () => {
    await run(async () => {
      const { data: order } = await api.post(`/partners/payments/${id}/checkout`);
      const signed = await openCheckout(order);
      if (!signed) return null;
      const { data } = await api.post(`/partners/payments/${id}/verify`, signed);
      return { message: data.status === 'successful' ? 'Payment received. Students are now enrolled.' : 'Your bank is still confirming this payment. The status updates on its own.' };
    }, { name: 'pay' });
    query.reload();
  };
  return <Loaded query={query}>{(p) => {
    const open = ['pending', 'initiated', 'failed'].includes(p.status);
    return (
      <>
        <PageHeader title={`Order ${p.orderRef}`} text={p.upload ? `For ${p.upload.originalName}` : PURPOSE[p.purpose]} back={{ to: '/partner/payments', label: 'Payments' }}><Status of={STATUS.payment} value={p.status} /></PageHeader>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Card title="Breakdown"><PriceBreakdown quote={p.pricingSnapshot} /></Card>
          <Card title={open ? 'Pay for this order' : 'Payment'}>
            {open ? (
              <div className="space-y-4">
                <p className="text-3xl font-semibold tabular-nums">{money(p.amount)}</p>
                {p.status === 'failed' && <p role="alert" className="text-bad">The last attempt did not go through{p.failureReason ? `: ${p.failureReason}` : '.'} You can try again.</p>}
                <p className="text-muted">{p.upload ? 'Students get access as soon as payment is confirmed.' : 'You can import students as soon as payment is confirmed.'}{site.supportEmail && <> To pay by bank transfer, write to {site.supportEmail} with the order number.</>}</p>
                <div className="flex flex-wrap gap-2"><Button busy={busy === 'pay'} onClick={pay}>Pay {money(p.amount)}</Button>{p.upload && <Button variant="danger" onClick={() => setCancelling(true)}>Cancel order</Button>}</div>
              </div>
            ) : (
              <><Details items={[['Amount', money(p.amount)], ['Paid', dateTime(p.paidAt)], ['Method', PAY_METHOD[p.method]], ['Reference', p.gatewayPaymentId ?? p.offlineReference], p.refundedAmount > 0 && ['Refunded', money(p.refundedAmount)]]} />{p.upload && <p className="mt-5"><TextLink to={`/partner/uploads/${p.upload._id}`}>View the uploaded students</TextLink></p>}</>
            )}
          </Card>
        </div>
        {cancelling && <Confirm title={`Cancel order ${p.orderRef}?`} text="The students in this upload will be removed. You can upload the file again later." action="Cancel order" danger busy={busy === 'cancel'} onClose={() => setCancelling(false)} onConfirm={async () => { const r = await run(() => api.post(`/partners/payments/${id}/cancel`), { name: 'cancel' }); if (r.ok) query.reload(); return r.ok; }} />}
      </>
    );
  }}</Loaded>;
}
