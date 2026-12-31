import env from './env.js';

export const paymentConfig = {
  baseUrl: 'https://api.razorpay.com/v1',
  keyId: env.RAZORPAY_KEY_ID,
  keySecret: env.RAZORPAY_KEY_SECRET,
  webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  get enabled() {
    return Boolean(this.keyId && this.keySecret);
  },
};
