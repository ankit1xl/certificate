// Builds the OpenAPI document. Addresses, access, parameters, bodies and uploads come from the routers themselves; the words come from endpoints.js.
import { STATUS_CODES } from 'node:http';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { listQuery } from '../validators/common.js';
import { areas, examples, fields, info } from './endpoints.js';
import { envelopes, errors, securitySchemes } from './shared.js';

const ref = (kind, name) => ({ $ref: `#/components/${kind}/${name}` });

/** Every route of a router, with the notes of the middleware that runs before its handler. */
export function routesOf(router, prefix = '', before = []) {
  const seen = [...before];
  return router.stack.flatMap((layer) => {
    const path = prefix + (layer.rawPath === '/' ? '' : layer.rawPath);
    if (layer.route) {
      const notes = [...seen.filter((s) => path.startsWith(s.path)).map((s) => s.docs), ...layer.route.stack.map((l) => l.handle.docs).filter(Boolean)];
      return Object.keys(layer.route.methods).map((method) => ({ key: `${method.toUpperCase()} ${path.replace(/^\/api/, '')}`, method, path, notes }));
    }
    if (layer.handle.stack) return routesOf(layer.handle, path, seen);
    if (layer.handle.docs) seen.push({ path, docs: layer.handle.docs });
    return [];
  });
}
export const apiRoutes = (app) => routesOf(app.router).filter((r) => r.path.startsWith('/api/'));
export const summaries = new Map(areas.flatMap(({ name, endpoints }) => Object.entries(endpoints).map(([key, entry]) => [key, { tag: name, ...(typeof entry === 'string' ? { summary: entry } : entry) }])));

const ID = '^[a-fA-F\\d]{24}$';
/** What JSON Schema cannot tell by itself. */
function complete({ zodSchema, jsonSchema }) {
  const { def } = zodSchema._zod;
  if (def.type === 'date') Object.assign(jsonSchema, { type: 'string', description: 'A date, or a date with a time' });
  // The address is cleaned up first and checked after that. Only the first step would show.
  if (def.type === 'pipe' && def.out._zod.def.format === 'email') jsonSchema.format = 'email';
  // JSON Schema has no flag for "upper or lower case".
  if (jsonSchema.pattern && def.checks?.some((c) => c._zod.def.pattern?.flags.includes('i'))) jsonSchema.pattern = jsonSchema.pattern.replace(/[a-z]-[a-z]/g, (range) => range + range.toUpperCase());
  if (jsonSchema.pattern === ID) jsonSchema.examples = [examples.course];
  for (const [name, field] of Object.entries(def.type === 'object' ? def.shape : {})) {
    const property = jsonSchema.properties[name];
    // An example is shown only where the real check accepts it.
    if (name in examples && !property.enum && field.safeParse(examples[name]).success) property.examples = [examples[name]];
  }
}
export function schemaOf(schema) {
  const { $schema, ...rest } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any', override: complete });
  return rest;
}
/** Several checks on one request, such as an ID and then the filters. */
const merged = (list) => ({ type: 'object', properties: Object.assign({}, ...list.map((s) => s.properties)), required: list.flatMap((s) => s.required ?? []) });

const listFields = schemaOf(listQuery()).properties;
const parameter = (where, name, schema, required, description) => ({ name, in: where, ...(required && { required }), ...(description && { description }), schema });

function parametersOf(path, { params, query }, words = {}) {
  // A handler that checks a name by itself lists the possible values in endpoints.js.
  const inPath = [...path.matchAll(/:(\w+)/g)].map(([, name]) => {
    const choices = Array.isArray(words[name]) ? words[name] : undefined;
    return parameter('path', name, params.properties[name] ?? { type: 'string', ...(choices && { enum: choices }) }, true, choices ? undefined : words[name] ?? fields[name]);
  });
  const inQuery = Object.entries(query.properties).map(([name, schema]) => (!words[name] && isDeepStrictEqual(schema, listFields[name])
    ? ref('parameters', name) : parameter('query', name, schema, query.required.includes(name), words[name] ?? fields[name])));
  return [...inPath, ...inQuery];
}
function bodyOf(schemas, upload, { body: own, example }) {
  if (!own && !schemas.length && !upload) return null;
  if (!upload) { const schema = own ?? (schemas.length === 1 ? schemas[0] : merged(schemas)); return { required: Boolean(own || schema.required?.length), content: { 'application/json': { schema, ...(example && { example }) } } }; }
  const { properties, required } = merged(schemas);
  const files = Object.fromEntries(upload.files.map((name) => [name, { type: 'string', format: 'binary', description: `${upload.extensions.join(', ')}. At most ${upload.maxMb} MB${upload.files.length > 1 ? ' for all files together' : ''}` }]));
  return { required: true, content: { 'multipart/form-data': { schema: { type: 'object', properties: { ...properties, ...files }, required: [...required, ...upload.required] } } } };
}

const NO_FILE = '`NO_FILE`: no file was sent.';
const PEOPLE = { student: 'students', partner: 'partners', admin: 'staff', super_admin: 'super admins' };
const sentence = (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
function accessOf({ auth, roles, permissions }) {
  if (auth !== 'required') return auth ? 'Anyone. Signing in is optional' : 'Anyone, without signing in';
  // "x.manage" includes "x.view".
  const needed = permissions.filter((p) => !permissions.includes(p.replace('.view', '.manage')) || p.endsWith('.manage'));
  if (needed.length) return `Staff with ${needed.map((p) => `\`${p}\``).join(' and ')}, and super admins${roles?.includes('partner') ? '. Partners for their own data' : ''}`;
  return roles ? sentence(roles.map((r) => PEOPLE[r]).join(' and ')) : 'Everyone who is signed in';
}
const limitText = ({ requests, seconds, each }) => `${requests} requests in ${seconds < 60 ? `${seconds} seconds` : seconds === 60 ? 'a minute' : `${seconds / 60} minutes`} ${each ? 'for each person' : 'from one address'}`;

/** One operation. Without an entry in endpoints.js it still appears, and tests/openapi.test.js fails. */
function operationOf({ key, method, path, notes }, entry = { summary: key, tag: 'Other' }) {
  const all = (name) => notes.map((n) => n[name]).filter(Boolean);
  const schemas = (part) => all('schemas').filter((s) => s[part]).map((s) => schemaOf(s[part]));
  const query = merged(schemas('query')); const bodies = schemas('body');
  const [upload] = all('upload'); const auth = all('auth').at(-1); const permissions = [...new Set(all('permission'))];
  const roles = all('roles').reduce((left, next) => (left ? left.filter((r) => next.includes(r)) : next), undefined);
  const limits = all('limit');

  const usual = {
    ...((bodies.length || upload || Object.keys(query.properties).length) && { 400: true }), ...(auth === 'required' && { 401: true }), ...((roles || permissions.length || all('profile').length) && { 403: true }),
    ...(path.includes(':') && { 404: true }), ...(upload && { 413: true, 415: true }), ...((all('schemas').length || upload) && { 422: true }), ...(limits.length && { 429: true }),
  };
  const isList = 'page' in query.properties && 'limit' in query.properties;
  const answer = (description, types = []) => ({ description, content: { ...(!types.length && { 'application/json': { schema: ref('schemas', isList ? 'List' : 'Success') } }), ...Object.fromEntries(types.map((type) => [type, { schema: type.includes('json') ? {} : { type: 'string', format: 'binary' } }])) } });
  const ok = entry.ok ?? 200; const files = [entry.file ?? []].flat();
  const good = ok === 204 ? { description: 'Done, without a body' } : answer(entry.returns ?? (isList ? 'One page of the list' : 'Done. `data` is null.'), files);
  if (entry.orFile) Object.assign(good.content, answer('', entry.orFile).content);
  const responses = { [ok]: good };
  for (const status of new Set([...Object.keys(usual), ...Object.keys(entry.answers ?? {})])) {
    const words = entry.answers?.[status] ?? (status === '422' && upload?.required.length && NO_FILE); const shared = errors[status];
    if (entry.answers?.[status] === false) continue; // the usual answer cannot happen here
    if (status < 400) responses[status] = answer(words);
    else if (usual[status] && !words) responses[status] = ref('responses', shared.name);
    else responses[status] = { description: usual[status] ? `${shared.description} ${words}` : words, content: { 'application/json': { schema: ref('schemas', 'Error') } } };
  }
  responses.default = ref('responses', 'Unexpected');

  const requestBody = bodyOf(bodies, upload, entry);
  return {
    tags: [entry.tag], summary: entry.summary, operationId: method + path.replace(/^\/api/, '').split(/[^a-z0-9]+/i).map((w) => w && w[0].toUpperCase() + w.slice(1)).join(''),
    description: [entry.description, `**Access:** ${entry.access ?? accessOf({ auth, roles, permissions })}.`, limits.length > 1 && `**Limit:** ${limitText(limits.at(-1))}.`].filter(Boolean).join('\n\n'),
    security: entry.security ? [{ [entry.security]: [] }] : auth === 'required' ? [{ accessToken: [] }] : auth ? [{}, { accessToken: [] }] : [],
    parameters: parametersOf(path, { params: merged(schemas('params')), query }, entry.params), ...(requestBody && { requestBody }), responses,
  };
}

export function buildDocument(app) {
  const paths = {};
  for (const route of apiRoutes(app)) (paths[route.path.replace(/^\/api/, '').replace(/:(\w+)/g, '{$1}')] ??= {})[route.method] = operationOf(route, summaries.get(route.key));
  return {
    openapi: '3.1.0', info, servers: [{ url: '/api' }], tags: areas.map(({ name, description }) => ({ name, description })), paths,
    components: {
      securitySchemes, schemas: envelopes,
      parameters: Object.fromEntries(Object.entries(listFields).map(([name, schema]) => [name, parameter('query', name, schema, false, fields[name])])),
      responses: Object.fromEntries(Object.entries(errors).map(([status, { name, description, headers }]) => [name, { description: description ?? STATUS_CODES[status], ...(headers && { headers }), content: { 'application/json': { schema: ref('schemas', 'Error') } } }])),
    },
  };
}
