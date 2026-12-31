import crypto from 'node:crypto';
import env from '../config/env.js';
import { paymentConfig } from '../config/payment.js';
import Enrollment from '../models/Enrollment.js';
import ExcelUpload from '../models/ExcelUpload.js';
import Partner from '../models/Partner.js';
import Payment from '../models/Payment.js';
import Setting from '../models/Setting.js';
import User from '../models/User.js';
import WebhookEvent from '../models/WebhookEvent.js';
import AppError, { isDuplicateKey, notFound } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';
import { background, stopAt } from '../utils/background.js';
import { hmacSha256, newOrderRef, safeEqual } from '../utils/crypto.js';
import { formatMoney } from '../utils/money.js';
import { inviteUser } from './authService.js';
import { issueEligible } from './certificateService.js';
import { queueEmail, queueEmails } from './emailService.js';
import { rollbackUpload } from './importService.js';
import { b, notify, notifyMany, staffWith } from './notifyService.js';
import { quoteRegistration } from './pricingService.js';
import * as razorpay from './razorpayClient.js';
import { syncSearch } from './search/index.js';

const OPEN = ['pending', 'initiated', 'failed'];
const PAID = ['successful', 'partially_refunded', 'refunded'];
const partnerUrl = `${env.APP_URL}/partner/payments`;

async function emailPartner(payment, template, extra) {
  const partner = await Partner.findById(payment.partner);
  await queueEmail({ user: partner.user, to: partner.email, template, data: { name: partner.contactPerson, amount: formatMoney(payment.amount, payment.currency), orderRef: payment.orderRef, url: partnerUrl, ...extra } });
}
/** Tells the partner, unless they are the one who did it. */
async function notifyPartner(payment, kind, parts, actorId) {
  const partner = await Partner.findById(payment.partner).select('user').lean();
  await notify({ userId: partner?.user, actorId, kind, parts, href: `/partner/payments/${payment._id}` });
}
async function flagForReview(payment, reason) {
  await Payment.updateOne({ _id: payment._id }, { needsReview: reason });
  await audit(undefined, 'payment.needs_review', 'Payment', payment._id, { summary: reason });
  const { supportEmail } = await Setting.current();
  await queueEmail({ to: supportEmail, template: 'paymentReview', data: { orderRef: payment.orderRef, reason, url: `${env.APP_URL}/admin/payments` } });
}

const SLICE = 50;
const LEASE = 5 * 60_000;
const lease = () => new Date(Date.now() + LEASE);
/** Runs `work` for every item, a few at a time. */
async function fewAtATime(items, work, lanes = 5) {
  const queue = [...items];
  await Promise.all(Array.from({ length: lanes }, async () => { while (queue.length) await work(queue.shift()); }));
}

/** Tells the students in one slice of an order, and issues certificates that only waited for the payment. */
async function fulfilSlice(payment, ids) {
  const opened = await Enrollment.find({ _id: { $in: ids }, announceFor: payment._id, status: { $ne: 'cancelled' } }).populate('course', 'title').populate('student', 'user name email').lean();
  const users = await User.find({ _id: { $in: opened.map((e) => e.student.user) } }).select('+passwordHash');
  await fewAtATime(users.filter((u) => !u.passwordHash && !u.invitedAt), inviteUser);
  await queueEmails(opened.map((e) => ({ user: e.student.user, to: e.student.email, template: 'courseEnrolled', data: { name: e.student.name, course: e.course.title, url: `${env.APP_URL}/student/courses` } })));
  await notifyMany(opened.map((e) => ({ userId: e.student.user, kind: 'enrollment_assigned', parts: ['You were enrolled in ', b(e.course.title)], href: `/student/courses/${e._id}` })));
  await Enrollment.updateMany({ _id: { $in: ids }, announceFor: payment._id }, { $unset: { announceFor: 1 } });
  // Students who already met the rules before paying for an extra certificate get it now.
  await fewAtATime(ids, issueEligible);
}

/**
 * Activates everything a paid order covers. Progress is kept in the database, because the server may stop at any
 * moment: a later run continues with the slice that was not finished. The caller holds the order's lease.
 */
async function fulfil(payment) {
  await Enrollment.updateMany(
    { 'entitlements.payment': payment._id },
    { $set: { 'entitlements.$[e].status': 'active', 'entitlements.$[e].activatedAt': new Date() } },
    { arrayFilters: [{ 'e.payment': payment._id, 'e.status': 'pending' }] },
  );
  // Opening an enrollment and noting that its student must be told is one step, so nobody can be missed.
  await Enrollment.updateMany({ 'entitlements.payment': payment._id, status: 'pending_payment' }, { status: 'active', announceFor: payment._id });

  const ids = [...new Set(payment.items.map((i) => String(i.enrollment)))];
  const until = stopAt();
  const announce = async () => {
    for (let at = payment.fulfilledCount ?? 0; at < ids.length; at += SLICE) {
      if (Date.now() >= until) { // out of time: hand over to the next run
        await Payment.updateOne({ _id: payment._id }, { leaseUntil: new Date() });
        return;
      }
      await fulfilSlice(payment, ids.slice(at, at + SLICE));
      await Payment.updateOne({ _id: payment._id }, { fulfilledCount: at + SLICE, leaseUntil: lease() });
    }
    await Payment.updateOne({ _id: payment._id }, { $set: { fulfilledAt: new Date() }, $unset: { leaseUntil: 1 } });
  };
  if (ids.length <= SLICE) await announce();
  else background(`Order ${payment.orderRef}, which will be retried`, announce);
}
const unfulfilled = () => ({ status: { $in: ['successful', 'partially_refunded'] }, fulfilledAt: null, $or: [{ leaseUntil: null }, { leaseUntil: { $lte: new Date() } }] });
/** Continues an order nobody is working on. Taking the lease is one step, so two processes never do the same order. */
async function resume(id) {
  const payment = await Payment.findOneAndUpdate({ _id: id, ...unfulfilled() }, { leaseUntil: lease() }, { returnDocument: 'after' });
  if (payment) await fulfil(payment);
}

/** Single entry point for "this order is paid". Only the first caller changes the status. */
export async function fulfilPayment(id, { method, gatewayPaymentId, offlineReference, payerId }, ctx) {
  const payment = await Payment.findOneAndUpdate(
    { _id: id, status: { $in: OPEN } },
    { $set: { status: 'successful', method, gatewayPaymentId, offlineReference, paidAt: new Date(), leaseUntil: lease() }, $unset: { failureReason: 1 } },
    { returnDocument: 'after' },
  );
  if (!payment) {
    const current = await Payment.findById(id);
    if (gatewayPaymentId && current.gatewayPaymentId !== gatewayPaymentId) {
      await flagForReview(current, `Razorpay payment ${gatewayPaymentId} was captured but this order was already ${current.status}. Refund it in the Razorpay dashboard.`);
    } else await resume(id);
    return Payment.findById(id);
  }
  await audit(ctx, 'payment.successful', 'Payment', id, { summary: `${payment.orderRef}: ${formatMoney(payment.amount)} (${method})` });
  await syncSearch('payments', payment._id);
  await fulfil(payment);
  if (payment.amount > 0) {
    const actorId = ctx?.user?._id ?? payerId;
    const parts = ['Payment ', b(payment.orderRef), ` of ${formatMoney(payment.amount, payment.currency)} was successful`];
    await notifyPartner(payment, 'payment_successful', parts, actorId);
    await notify({ userId: await staffWith('payments.manage'), actorId, kind: 'payment_successful', parts, href: `/admin/payments/${payment._id}` });
  }
  if (payment.amount > 0) await emailPartner(payment, 'paymentSuccess');
  return Payment.findById(id);
}
export async function retryUnfulfilled() {
  const list = await Payment.find(unfulfilled()).select('_id').sort({ paidAt: 1 }).limit(20).lean();
  for (const p of list) await resume(p._id);
}

const ownPayment = async (partnerId, id) => {
  const p = await Payment.findOne({ _id: id, partner: partnerId });
  if (!p) throw notFound('Payment');
  return p;
};

export async function startCheckout(partner, id) {
  let payment = await ownPayment(partner._id, id);
  if (!OPEN.includes(payment.status)) throw new AppError(409, `This order is already ${payment.status.replace('_', ' ')}`);
  if (!payment.gatewayOrderId) {
    const order = await razorpay.createOrder({ amount: payment.amount, currency: payment.currency, receipt: payment.orderRef });
    // If two tabs race, the first stored order wins and the other is never shown.
    await Payment.updateOne({ _id: id, gatewayOrderId: null, status: { $in: OPEN } }, { gatewayOrderId: order.id, method: 'razorpay' });
  }
  payment = await Payment.findOneAndUpdate({ _id: id, status: { $in: OPEN } }, { status: 'initiated' }, { returnDocument: 'after' });
  if (!payment) throw new AppError(409, 'This order can no longer be paid');
  await syncSearch('payments', payment._id);
  const { organizationName } = await Setting.current();
  return {
    keyId: paymentConfig.keyId, orderId: payment.gatewayOrderId, amount: payment.amount, currency: payment.currency,
    name: organizationName, description: payment.orderRef, prefill: { name: partner.contactPerson, email: partner.email, contact: partner.phone },
  };
}

async function settle(payment, gatewayPayment, payerId) {
  const { id, status, amount, currency, order_id: orderId } = gatewayPayment;
  if (orderId !== payment.gatewayOrderId || amount !== payment.amount || currency !== payment.currency) {
    await flagForReview(payment, `Razorpay payment ${id} does not match this order's amount or reference.`);
    throw new AppError(409, 'The payment does not match this order. Our team has been notified.', { code: 'PAYMENT_MISMATCH' });
  }
  if (status !== 'captured') return payment; // authorized only: the webhook confirms it later
  return fulfilPayment(payment._id, { method: 'razorpay', gatewayPaymentId: id, payerId });
}

/** The browser's word is never enough: check the signature, then ask Razorpay for the real payment. */
export async function verifyCheckout(partner, id, { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature }) {
  const payment = await ownPayment(partner._id, id);
  const valid = paymentConfig.enabled && orderId === payment.gatewayOrderId
    && safeEqual(hmacSha256(`${orderId}|${paymentId}`, paymentConfig.keySecret), signature);
  if (!valid) throw new AppError(400, 'Payment could not be verified', { code: 'BAD_SIGNATURE' });
  // The partner is watching this happen, so only staff are notified. Payments confirmed by webhook alone notify both.
  return settle(payment, await razorpay.fetchPayment(paymentId), partner.user);
}

async function applyRefundEvent(refund) {
  const payment = await Payment.findOne({ gatewayPaymentId: refund.payment_id });
  if (!payment) return;
  const known = payment.refunds.some((r) => r.gatewayRefundId === refund.id || (r.key && r.key === refund.notes?.refundKey));
  if (!known) {
    // Refund made directly in the Razorpay dashboard.
    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, 'refunds.gatewayRefundId': { $ne: refund.id } },
      { $inc: { refundedAmount: refund.amount }, $push: { refunds: { amount: refund.amount, gatewayRefundId: refund.id, reason: 'Refunded in Razorpay' } } },
      { returnDocument: 'after' },
    );
    if (updated) await afterRefund(updated);
  }
}

export async function handleWebhook(rawBody, signature, eventId) {
  if (!paymentConfig.webhookSecret) throw new AppError(503, 'Webhook is not configured');
  if (!safeEqual(hmacSha256(rawBody, paymentConfig.webhookSecret), signature)) throw new AppError(400, 'Invalid signature', { code: 'BAD_SIGNATURE' });
  const event = JSON.parse(rawBody.toString('utf8'));
  const id = eventId || hmacSha256(rawBody, 'event-id');
  if (await WebhookEvent.exists({ eventId: id, processedAt: { $ne: null } })) return 'duplicate';

  const entity = event.payload?.payment?.entity;
  if (['payment.captured', 'order.paid'].includes(event.event) && entity) {
    const payment = await Payment.findOne({ gatewayOrderId: entity.order_id });
    // A mismatch is recorded for staff; retrying the webhook would not change it.
    if (payment) await settle(payment, entity).catch((err) => { if (err.code !== 'PAYMENT_MISMATCH') throw err; });
  } else if (event.event === 'payment.failed' && entity) {
    const payment = await Payment.findOneAndUpdate(
      { gatewayOrderId: entity.order_id, status: { $in: ['pending', 'initiated'] } },
      { status: 'failed', failureReason: entity.error_description?.slice(0, 500) }, { returnDocument: 'after' },
    );
    if (payment) {
      await syncSearch('payments', payment._id);
      await emailPartner(payment, 'paymentFailed');
      await notifyPartner(payment, 'payment_failed', ['Payment ', b(payment.orderRef), ' failed. You can try again.']);
    }
  } else if (event.event === 'refund.processed') await applyRefundEvent(event.payload.refund.entity);

  // Recorded last: if handling failed, Razorpay retries and every handler above is repeatable.
  await WebhookEvent.create({ eventId: id, type: event.event, processedAt: new Date() }).catch((err) => { if (!isDuplicateKey(err)) throw err; });
  return 'processed';
}

export async function recordOffline(id, reference, ctx) {
  const payment = await Payment.findById(id);
  if (!payment) throw notFound('Payment');
  if (!OPEN.includes(payment.status)) throw new AppError(409, `This order is already ${payment.status.replace('_', ' ')}`);
  return fulfilPayment(id, { method: 'offline', offlineReference: reference }, ctx);
}

async function afterRefund(payment, ctx) {
  const full = payment.refundedAmount >= payment.amount;
  await Payment.updateOne({ _id: payment._id }, { status: full ? 'refunded' : 'partially_refunded' });
  if (full) {
    await Enrollment.updateMany({ 'entitlements.payment': payment._id }, { $set: { 'entitlements.$[e].status': 'refunded' } }, { arrayFilters: [{ 'e.payment': payment._id }] });
    // Access ends when nothing paid for is left on the enrollment.
    await Enrollment.updateMany({ 'entitlements.payment': payment._id, entitlements: { $not: { $elemMatch: { status: { $in: ['active', 'pending'] } } } } }, { status: 'cancelled' });
  }
  await syncSearch('payments', payment._id);
  const amount = formatMoney(payment.refunds.at(-1)?.amount ?? payment.refundedAmount, payment.currency);
  await emailPartner(payment, 'paymentRefunded', { amount, full });
  await notifyPartner(payment, 'payment_refunded', [`${amount} was refunded for payment `, b(payment.orderRef)], ctx?.user?._id);
  await audit(ctx, 'payment.refunded', 'Payment', payment._id, { summary: `${payment.orderRef}: ${formatMoney(payment.refundedAmount)} of ${formatMoney(payment.amount)} refunded` });
}

export async function refundPayment(id, { amount, reason }, ctx) {
  const key = crypto.randomUUID();
  // Reserving the amount first stops two refunds from exceeding what was paid.
  const payment = await Payment.findOneAndUpdate(
    { _id: id, status: { $in: ['successful', 'partially_refunded'] }, $expr: { $lte: [{ $add: ['$refundedAmount', amount] }, '$amount'] } },
    { $inc: { refundedAmount: amount }, $push: { refunds: { key, amount, reason, by: ctx.user._id } } }, { returnDocument: 'after' },
  );
  if (!payment) throw (await Payment.exists({ _id: id })) ? new AppError(422, 'The amount is more than what is left to refund') : notFound('Payment');
  if (payment.method === 'razorpay') {
    try {
      const refund = await razorpay.createRefund(payment.gatewayPaymentId, { amount, notes: { refundKey: key } });
      await Payment.updateOne({ _id: id, 'refunds.key': key }, { 'refunds.$.gatewayRefundId': refund.id });
    } catch (err) {
      if (err.code === 'GATEWAY_UNREACHABLE') {
        // The refund may have gone through. Keep it reserved so it cannot be sent twice.
        await afterRefund(payment, ctx);
        await flagForReview(payment, `Razorpay did not confirm a refund of ${formatMoney(amount)}. Check the Razorpay dashboard.`);
        throw new AppError(502, 'Razorpay did not confirm the refund. Check the Razorpay dashboard before trying again.', { code: err.code });
      }
      await Payment.updateOne({ _id: id }, { $inc: { refundedAmount: -amount }, $pull: { refunds: { key } } });
      throw err;
    }
  }
  await afterRefund(payment, ctx);
  return Payment.findById(id);
}

/** Cancels an unpaid order and removes the records its import created. */
export async function cancelPayment(id, ctx, partnerId) {
  const payment = await Payment.findOne({ _id: id, ...(partnerId && { partner: partnerId }) });
  if (!payment) throw notFound('Payment');
  if (partnerId && payment.purpose === 'partner_registration') throw new AppError(403, 'Only an administrator can waive the registration fee');
  if (payment.gatewayOrderId && paymentConfig.enabled && OPEN.includes(payment.status)) {
    const order = await razorpay.fetchOrder(payment.gatewayOrderId);
    if (order.status !== 'created' && order.amount_paid > 0) throw new AppError(409, 'A payment for this order is being confirmed. Refresh in a minute.');
  }
  const cancelled = await Payment.findOneAndUpdate({ _id: id, status: { $in: OPEN } }, { status: 'cancelled' });
  if (!cancelled) throw new AppError(409, 'Only unpaid orders can be cancelled');
  if (payment.upload) {
    await rollbackUpload(payment.upload);
    await ExcelUpload.updateOne({ _id: payment.upload }, { status: 'cancelled' });
    await syncSearch('uploads', payment.upload);
  }
  await syncSearch('payments', payment._id);
  await audit(ctx, 'payment.cancelled', 'Payment', id, { summary: payment.orderRef });
}

export async function createRegistrationPayment(partnerId) {
  const quote = await quoteRegistration(partnerId);
  if (!quote) return;
  const payment = await Payment.create({ orderRef: newOrderRef(), purpose: 'partner_registration', partner: partnerId, items: [], pricingSnapshot: quote, amount: quote.total, currency: quote.currency })
    .catch((err) => { if (!isDuplicateKey(err)) throw err; });
  await syncSearch('payments', payment?._id);
}
export const PAID_STATUSES = PAID;
export const OPEN_STATUSES = OPEN;
