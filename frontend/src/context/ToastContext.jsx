// featureos:draggable-sidebar@1.1.1
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const Context = createContext(null);
export const useToast = () => useContext(Context);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const dismiss = useCallback((id) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const push = useCallback((tone, message) => {
    const id = crypto.randomUUID();
    setItems((list) => [...list.slice(-2), { id, tone, message }]);
    setTimeout(() => dismiss(id), tone === 'bad' ? 9000 : 5000);
  }, [dismiss]);
  const value = useMemo(() => ({ success: (m) => push('good', m), error: (m) => push('bad', m), info: (m) => push('info', m) }), [push]);
  return (
    <Context.Provider value={value}>
      {children}
      {/* popover=manual keeps messages above open dialogs */}
      <div popover="manual" ref={(el) => { if (el && items.length) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } else if (el?.matches(':popover-open')) el.hidePopover(); }}
        aria-live="polite" className="fixed inset-auto right-4 bottom-4 m-0 w-[min(24rem,calc(100vw-2rem))] space-y-2 bg-transparent">
        {items.map(({ id, tone, message }) => (
          <div key={id} role={tone === 'bad' ? 'alert' : 'status'} className="ui-toast flex items-start gap-3 rounded-lg border border-line bg-surface p-3 pl-4 text-text shadow-lg">
            {tone === 'bad' ? <CircleAlert className="mt-0.5 size-5 shrink-0 text-bad" /> : tone === 'info' ? <Info className="mt-0.5 size-5 shrink-0 text-muted" /> : <CircleCheck className="mt-0.5 size-5 shrink-0 text-good" />}
            <p className="flex-1 text-sm">{message}</p>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(id)} className="rounded p-1 text-muted hover:bg-sunken"><X className="size-4" /></button>
          </div>
        ))}
      </div>
    </Context.Provider>
  );
}
