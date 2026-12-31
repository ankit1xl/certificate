// Vercel builds this file into the function that answers /api/* and /verify/*. See vercel.json and docs/DEPLOY-VERCEL.md.
export { default } from '../backend/serverless.js';

export const config = { supportsResponseStreaming: true };
