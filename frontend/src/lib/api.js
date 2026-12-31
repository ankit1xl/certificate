import axios from 'axios';

let accessToken = null;
let onSessionEnd = () => {};
let refreshing = null;

export const setAccessToken = (t) => { accessToken = t; };
export const setSessionEndHandler = (fn) => { onSessionEnd = fn; };

const http = axios.create({ baseURL: '/api', timeout: 120_000, withCredentials: true });
http.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

/** Shared by all callers, so ten expired requests cause one refresh. */
export function refreshSession() {
  refreshing ??= axios.post('/api/auth/refresh', null, { withCredentials: true, timeout: 15_000 })
    .then((r) => { accessToken = r.data.data.accessToken; return r.data.data.user; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function toError(error) {
  if (axios.isCancel(error)) return error;
  let body = error.response?.data;
  if (body instanceof Blob) body = await body.text().then(JSON.parse).catch(() => null);
  const fallback = error.response?.status === 413 ? 'This file is too large to upload.'
    : error.code === 'ECONNABORTED' ? 'This is taking too long. Check your connection and try again.'
    : error.response ? 'The server could not complete this. Try again.' : 'Could not reach the server. Check your connection and try again.';
  return Object.assign(new Error(body?.message ?? fallback), { status: error.response?.status, code: body?.code, details: body?.details });
}
http.interceptors.response.use((r) => r, async (error) => {
  const { config, response } = error;
  if (response?.status === 401 && accessToken && !config.retried) {
    try {
      await refreshSession();
      return await http({ ...config, retried: true });
    } catch (err) {
      if (err.response?.status === 401) { accessToken = null; onSessionEnd(); }
    }
  }
  throw await toError(error);
});

const clean = (params) => Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== '' && v != null));
export const api = {
  get: (url, params, options) => http.get(url, { params: clean(params), ...options }).then((r) => r.data),
  post: (url, body, options) => http.post(url, body, options).then((r) => r.data),
  put: (url, body) => http.put(url, body).then((r) => r.data),
  /** For the moment a page closes: the browser still delivers it, and nobody waits for the answer. */
  last: (url, body) => { fetch(`/api${url}`, { method: 'POST', keepalive: true, credentials: 'include', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(body) }).catch(() => {}); },
  delete: (url) => http.delete(url).then((r) => r.data),
  upload: (url, file) => { const form = new FormData(); form.append('file', file); return http.post(url, form).then((r) => r.data); },
  blob: (url, { params, method = 'get', data } = {}) => http.request({ url, method, data, params: clean(params), responseType: 'blob' }).then((r) => r.data),
  /** A file with its name, or { job } when the server answers 202 and finishes the work in the background. */
  file: async (url, { method = 'get', data, signal } = {}) => {
    const r = await http.request({ url, method, data, signal, responseType: 'blob' });
    if (r.status === 202) return { job: JSON.parse(await r.data.text()).data };
    return { blob: r.data, size: r.data.size, filename: nameFrom(r.headers['content-disposition']) };
  },
};
function nameFrom(header = '') {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  return encoded ? decodeURIComponent(encoded) : /filename="?([^";]+)"?/i.exec(header)?.[1] ?? 'export';
}
export function saveBlob(blob, filename) {
  const href = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

export async function download(url, filename, params) {
  saveBlob(await api.blob(url, { params }), filename);
}
