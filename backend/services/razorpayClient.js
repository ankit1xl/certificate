import { paymentConfig } from '../config/payment.js';
import AppError from '../utils/AppError.js';

async function call(method, path, body) {
  if (!paymentConfig.enabled) {
    throw new AppError(503, 'Online payment is not set up yet. Contact the administrator to pay another way.', { code: 'GATEWAY_OFF' });
  }
  let res;
  try {
    res = await fetch(paymentConfig.baseUrl + path, {
      method, signal: AbortSignal.timeout(15_000), body: body && JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${paymentConfig.keyId}:${paymentConfig.keySecret}`).toString('base64')}`,
      },
    });
  } catch {
    throw new AppError(502, 'The payment gateway did not respond. Try again.', { code: 'GATEWAY_UNREACHABLE' });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new AppError(502, json.error?.description ?? 'The payment gateway rejected the request', { code: 'GATEWAY_ERROR' });
  return json;
}
export const createOrder = ({ amount, currency, receipt }) => call('POST', '/orders', { amount, currency, receipt });
export const fetchOrder = (id) => call('GET', `/orders/${encodeURIComponent(id)}`);
export const fetchPayment = (id) => call('GET', `/payments/${encodeURIComponent(id)}`);
export const createRefund = (paymentId, { amount, notes }) => call('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { amount, notes });
