import Payment from '../models/Payment.js';
import * as service from '../services/paymentService.js';
import { querySource } from '../services/tables/index.js';
import { notFound } from '../utils/AppError.js';
import { reqCtx } from '../utils/audit.js';
import { ok, paged } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';

const own = (req) => (req.partner ? { partner: req.partner._id } : {});
const populate = [{ path: 'partner', select: 'organizationName' }, { path: 'upload', select: 'originalName' }];

export const list = async (req, res) => paged(res, await querySource(req.partner ? 'partner-payments' : 'admin-payments', req, tableQuery(req.valid.query)));
export const detail = async (req, res) => {
  const payment = await Payment.findOne({ _id: req.valid.params.id, ...own(req) }).select('-items').populate(populate).lean();
  if (!payment) throw notFound('Payment');
  if (req.partner) delete payment.needsReview;
  ok(res, payment);
};
export const refunds = async (req, res) => paged(res, await querySource('admin-payment-refunds', req, tableQuery(req.valid.query, { payment: req.valid.params.id })));
export const checkout = async (req, res) => ok(res, await service.startCheckout(req.partner, req.valid.params.id));
export const verify = async (req, res) => {
  const { _id, status, orderRef } = await service.verifyCheckout(req.partner, req.valid.params.id, req.valid.body);
  ok(res, { _id, status, orderRef });
};
export const cancel = async (req, res) => { await service.cancelPayment(req.valid.params.id, reqCtx(req), req.partner?._id); ok(res, null, 'Order cancelled'); };
export const offline = async (req, res) => ok(res, await service.recordOffline(req.valid.params.id, req.valid.body.reference, reqCtx(req)), 'Payment recorded');
export const refund = async (req, res) => ok(res, await service.refundPayment(req.valid.params.id, req.valid.body, reqCtx(req)), 'Refund recorded');
export const webhook = async (req, res) => ok(res, { result: await service.handleWebhook(req.body, req.get('x-razorpay-signature'), req.get('x-razorpay-event-id')) });
