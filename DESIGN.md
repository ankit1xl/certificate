# DESIGN.md: Certification Platform

> Read before changing any screen. Last updated: 2026-12-31

- **Users:** staff (daily, desktop), partners (weekly, desktop), students (phone and desktop), anyone verifying a certificate (once, usually on a phone).
- **Feel:** calm and trustworthy, like a printed certificate. The accent is ink blue unless a person picks another in display settings; good, warning and error colours never change. Serif headings on public pages only; dashboards use the sans font.
- **Tokens:** `frontend/src/index.css`, light and dark. Use `bg-surface`, `text-muted`, `text-bad` and so on, never raw colours. `bg-primary` is the exact accent, `text-primary` its readable version. Shared paddings come from `--pad-card`, `--pad-cell-x`, `--pad-cell-y`, `--control-h`, so the spacing setting reaches every page.
- **Components:** `components/ui/index.jsx`. Detail pages use `Loaded` + `useApi`. Changes use `useAction`. Forms with several fields use `useZodForm`.
- **Tables:** every list of records uses `components/table/DataTable`. Never a raw `<table>` or another grid. The server searches, filters, sorts and pages through `backend/services/tables`; add a source there for a new list. Search, filters, sort and page live in the address bar; columns and density are remembered per device.
- **Exports:** one dialog for the whole app. Open it with `ExportButton` or `useExport()`; never add a second download button for the same data. Files are built in `backend/services/export`.
- **Header:** `components/header`, mounted once for all signed-in pages except a running exam. Set a record's name in the breadcrumb with `useCrumb(name)`.
- **Display settings:** theme, accent, text size and spacing are kept per device under `cert.display` and applied by `public/display.js` before the first paint. That file stays separate because the security policy blocks inline scripts.
- **Scheduled reports:** `pages/reports`. Emails, PDFs, workbooks and shared report pages always use the light look; previews show the real file.
- **Statuses:** labels and tones only in `lib/labels.js`.
- **Dialogs:** `Modal` for short forms, `Confirm` for anything destructive, naming the item. No dialog on top of another, except the export preview.
- **Money:** API amounts are paise; show them with `money()`. Never calculate a fee in the browser.
- **Words:** "Issue" a certificate, not generate. "Partner", not client. "Order" for a payment request.
- **Language:** plain JavaScript with JSX; Zod at form boundaries.
- **Open:** the interface is English only.
