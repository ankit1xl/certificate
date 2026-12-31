// featureos:export-anywhere@1.0.1
import * as service from '../services/export/index.js';
import { ok, sendFile } from '../utils/http.js';

const callerOf = ({ user, partner, student }) => ({ user, partner, student });

export const source = async (req, res) => ok(res, await service.describe(req.valid.params.key, callerOf(req)));
export const count = async (req, res) => ok(res, { rows: await service.count(req.valid.body, callerOf(req)) });
export const create = async (req, res) => {
  const { file, job } = await service.runExport(req.valid.body, callerOf(req), { ip: req.ip });
  if (file) return sendFile(res, file);
  return ok(res, { jobId: job._id, filename: job.filename }, 'This export is taking a while. We will email you a link when it is ready.', 202);
};
export const preview = async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  ok(res, await service.preview(req.valid.body, callerOf(req)));
};
export const previewDownload = async (req, res) => sendFile(res, await service.previewFile(req.valid.params.token, callerOf(req), { ip: req.ip }));
export const job = async (req, res) => ok(res, await service.jobStatus(req.valid.params.id, req.user));
export const jobDownload = async (req, res) => sendFile(res, await service.jobFile(req.valid.params.id, callerOf(req)));
