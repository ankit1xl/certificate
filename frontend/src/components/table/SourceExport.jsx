// featureos:table-standard-format1@1.8.2
import ExportButton from '@/components/export/ExportButton';
import { useSource } from './useTableState';

/** Export for a screen that is not a list, such as a dashboard or a report. What it contains comes from the server. */
export default function SourceExport({ source: key, name, sub, params = {}, itemsLabel = 'Panels', scopeLabel }) {
  const { source } = useSource(key);
  const chosen = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
  // The server ignores params for 'all', so a chosen period has to go out as 'filtered'.
  const value = Object.keys(chosen).length ? 'filtered' : 'all';
  return (
    <ExportButton source={key} name={name} sub={sub} itemsLabel={source?.itemsLabel ?? itemsLabel} disabled={!source} query={{ params: chosen }}
      items={(source?.columns ?? []).map((c) => ({ key: c.key, label: c.label, locked: Boolean(c.locked) }))} scopes={[{ value, label: scopeLabel ?? `All of ${name.toLowerCase()}` }]} />
  );
}
