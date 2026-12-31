/* featureos:scheduled-reports-module@1.0.8 */
import * as consent from '../services/scheduledReports/consent.js';
import * as links from '../services/scheduledReports/links.js';
import * as s from '../services/scheduledReports/service.js';
import { reqCtx } from '../utils/audit.js';
import { created, ok, sendFile } from '../utils/http.js';

const TYPES = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const caller = (req) => ({ user: req.user, partner: req.partner });
const pages = (res, { items, total, page, limit, ...extra }) => res.json({ success: true, data: items, meta: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)), ...extra } });

export const options = async (req, res) => ok(res, await s.options(caller(req)));
export const partners = async (req, res) => ok(res, await s.partners(caller(req), req.valid.query));
export const people = async (req, res) => ok(res, await s.people(caller(req), req.valid.query));
export const list = async (req, res) => pages(res, await s.list(caller(req), req.valid.query));
export const read = async (req, res) => ok(res, await s.read(req.valid.params.id, caller(req)));
export const create = async (req, res) => created(res, await s.create(req.valid.body, caller(req), reqCtx(req)), 'Report saved');
export const update = async (req, res) => ok(res, await s.update(req.valid.params.id, req.valid.body, caller(req), reqCtx(req)), 'Report saved');
export const remove = async (req, res) => ok(res, await s.remove(req.valid.params.id, caller(req), reqCtx(req)), 'Report deleted');
export const setState = async (req, res) => ok(res, await s.setState(req.valid.params.id, req.valid.body.state, caller(req), reqCtx(req)));
export const sendNow = async (req, res) => ok(res, await s.sendNowById(req.valid.params.id, caller(req), reqCtx(req)));
export const preview = async (req, res) => ok(res, await s.preview(req.valid.body, caller(req)));
export const schedule = async (req, res) => ok(res, await s.schedulePlan(req.valid.body, caller(req)));
export const loginSize = async (req, res) => ok(res, await s.loginSize(req.valid.body.report, caller(req)));
export const test = async (req, res) => { const data = await s.test(req.valid.body.report, caller(req)); ok(res, data, data.message); };
export const sends = async (req, res) => pages(res, await s.sends(caller(req), req.valid.query));
export const send = async (req, res) => ok(res, await s.sendDetail(req.valid.params.id, caller(req)));
export const sendFileOf = async (req, res) => { const { id, kind } = req.valid.params; sendFile(res, { ...(await s.sendFile(id, kind, caller(req))), type: TYPES[kind] }); };

/** The token is in the address, so nothing may store the page, index it or pass its address on. */
export const guard = (_req, res, next) => { res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer' }); next(); };
export const link = async (req, res) => ok(res, await links.readLink(req.valid.params.token));
export const linkFile = async (req, res) => { const { token, kind } = req.valid.params; sendFile(res, { ...(await links.readLinkFile(token, kind)), type: TYPES[kind] }); };
export const stop = async (req, res) => ok(res, await links.stopLink(req.valid.params.token), 'You will not get these reports any more.');
export const resume = async (req, res) => ok(res, await links.resumeLink(req.valid.params.token), 'You will get these reports again.');
export const ask = async (req, res) => ok(res, await consent.readAsk(req.valid.params.token));
export const confirm = async (req, res) => ok(res, await consent.confirmAsk(req.valid.params.token), 'Your address is confirmed.');
export const refuse = async (req, res) => ok(res, await consent.refuseAsk(req.valid.params.token), 'You will not be asked again.');
