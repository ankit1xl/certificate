// The parts that many endpoints of the OpenAPI document share.
const success = { type: 'boolean', const: true };
const message = { type: 'string', description: 'A sentence for the person, when there is something to say' };

export const envelopes = {
  Success: { type: 'object', required: ['success', 'data'], properties: { success, message, data: { description: 'What the endpoint returns, described with each one' } } },
  List: {
    type: 'object', required: ['success', 'data', 'meta'],
    properties: {
      success, data: { type: 'array', items: { type: 'object' } },
      meta: { type: 'object', required: ['total', 'page', 'limit', 'pages'], properties: { total: { type: 'integer', description: 'Rows on all pages' }, page: { type: 'integer' }, limit: { type: 'integer' }, pages: { type: 'integer' } } },
    },
  },
  Error: {
    type: 'object', required: ['success', 'message'],
    properties: {
      success: { type: 'boolean', const: false }, message: { type: 'string', description: 'A sentence that can be shown to the person' },
      code: { type: 'string', description: 'For programs. It does not change when the message is reworded', examples: ['VALIDATION'] },
      details: { description: 'More about some errors. For VALIDATION an object with the message for each field', examples: [{ email: 'Enter a valid email address' }] },
    },
  },
};
/** Listed at an endpoint by openapi/index.js where they can happen. */
export const errors = {
  400: { name: 'BadRequest', description: 'The request cannot be read, or uses field names that are not allowed.' },
  401: { name: 'Unauthenticated', description: '`UNAUTHENTICATED`: the access token is missing or no longer valid. Refresh it or sign in again.' },
  403: { name: 'Forbidden', description: '`FORBIDDEN`: your role or permissions do not allow this. `PARTNER_NOT_ACTIVE`: the partner account is not active.' },
  404: { name: 'NotFound', description: '`NOT_FOUND`: it does not exist, or it is not yours.' },
  413: { name: 'TooLarge', description: '`LIMIT_FILE_SIZE`: the file is too large.' },
  415: { name: 'WrongFileType', description: '`FILE_TYPE`: this type of file is not accepted.' },
  422: { name: 'Invalid', description: '`VALIDATION`: a value is missing or wrong. `details` holds the message for each field.' },
  429: { name: 'TooManyRequests', description: '`RATE_LIMITED`: too many requests.', headers: { 'Retry-After': { description: 'Seconds to wait', schema: { type: 'integer' } } } },
  default: { name: 'Unexpected', description: 'Any other error. `INTERNAL` with status 500 means the problem is on our side.' },
};
export const securitySchemes = {
  refreshCookie: { type: 'apiKey', in: 'cookie', name: 'refresh_token', description: 'An HttpOnly cookie. Sign-in sets it and the browser sends it by itself.' },
  cronSecret: { type: 'http', scheme: 'bearer', description: 'The `CRON_SECRET` of the server, not an access token.' },
  webhookSignature: { type: 'apiKey', in: 'header', name: 'x-razorpay-signature', description: 'HMAC-SHA256 of the raw body, made by Razorpay with the webhook secret.' },
  // Last, because the page puts the cursor into the last box.
  accessToken: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'From the answer of `POST /auth/login`. It is valid for a short time only. This is the box for people.' },
};
