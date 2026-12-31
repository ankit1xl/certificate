/* featureos:export-anywhere@1.0.1 */
import { Download } from 'lucide-react';
import { Button } from '@/components/ui';
import { useExport } from './ExportProvider';

/** <ExportButton label="Export" source name sub itemsLabel items scopes query ids format /> opens the shared export dialog. */
export default function ExportButton({ label = 'Export', variant = 'secondary', size, className, disabled, icon = Download, ...request }) {
  const { openExport } = useExport();
  return (
    <Button variant={variant} size={size} className={className} disabled={disabled} icon={icon}
      data-export={request.source} aria-haspopup="dialog" aria-controls="export-dialog" onClick={() => openExport(request)}>{label}</Button>
  );
}
