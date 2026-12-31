const SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loading;
function load() {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = Object.assign(document.createElement('script'), { src: SRC, onload: resolve });
    s.onerror = () => { loading = null; s.remove(); reject(new Error('The payment window could not be loaded. Check your connection and try again.')); };
    document.head.append(s);
  });
  return loading;
}
/** Resolves with Razorpay's signed response, or null if the person closed the window. */
export async function openCheckout({ keyId, orderId, amount, currency, name, description, prefill }) {
  await load();
  return new Promise((resolve) => {
    new window.Razorpay({ key: keyId, order_id: orderId, amount, currency, name, description, prefill, handler: resolve, modal: { ondismiss: () => resolve(null) } }).open();
  });
}
