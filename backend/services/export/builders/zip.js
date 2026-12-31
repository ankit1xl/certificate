// featureos:export-anywhere@1.0.1
import { entryDate, FORMATS, infoText } from '../formats.js';
import { zipEntries } from '../zipFile.js';

/** The same rows once per chosen format, each written by its own builder, side by side at the top level. */
export default async function buildZip(data) {
  const entries = [];
  for (const format of ['xlsx', 'csv', 'json', 'pdf'].filter((f) => data.options.bundle.includes(f))) {
    entries.push({ path: `${data.stem}.${format}`, buffer: await FORMATS[format].build({ ...data, format }) });
  }
  entries.push({ path: 'export-info.txt', buffer: infoText(data.info) });
  return zipEntries(entries, entryDate(data.generatedAt));
}
