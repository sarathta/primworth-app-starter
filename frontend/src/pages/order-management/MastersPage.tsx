import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { NumberField, TextField } from './OrderFields';
import { deleteMaster, getMasters, saveMaster, type MasterKind, type MasterRecord } from '../../services/orderManagement';

const KINDS: { id: MasterKind; label: string; code?: boolean; wpm?: boolean }[] = [
  { id: 'customers', label: 'Customer' },
  { id: 'families', label: 'Family', wpm: true },
  { id: 'grades', label: 'Grade' },
  { id: 'sizes', label: 'Size' },
  { id: 'roll-modes', label: 'Roll mode', code: true },
];

const PAGINATOR = 'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';

export default function MastersPage() {
  const [kind, setKind] = useState<MasterKind>('customers');
  const [rows, setRows] = useState<MasterRecord[]>([]);
  const [search, setSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [editing, setEditing] = useState<MasterRecord | null>(null);
  const [open, setOpen] = useState(false);
  const selected = KINDS.find(item => item.id === kind) ?? KINDS[0];

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await getMasters(kind));
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Could not load masters.');
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(row => [row.name, row.code, row.wpm].some(value => value != null && String(value).toLowerCase().includes(term)));
  }, [rows, search]);

  function openNew() {
    setEditing({ id: 0, name: '', code: '', wpm: null });
    setDialogError('');
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.name.trim()) { setDialogError('Name is required.'); return; }
    if (selected.code && !editing.code?.trim()) { setDialogError('Code is required.'); return; }
    setSaving(true);
    setDialogError('');
    try {
      await saveMaster(kind, {
        name: editing.name.trim(),
        code: selected.code ? editing.code?.trim() ?? '' : null,
        wpm: selected.wpm ? editing.wpm : null,
      }, editing.id || undefined);
      setOpen(false);
      await load();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  function askRemove(row: MasterRecord) {
    confirmDialog({
      message: `Delete ${row.name}?`,
      header: 'Delete',
      icon: 'pi pi-exclamation-triangle',
      acceptClassName: 'p-button-danger',
      accept: () => {
        void deleteMaster(kind, row.id).then(load).catch(err => setError(err instanceof Error ? err.message : 'Could not delete.'));
      },
    });
  }

  return (
    <div className="order-table-page">
      <ConfirmDialog />
      {/* {error && <p className="order-table-alert" role="alert">{error}</p>} */}
      <Dialog
        header={editing?.id ? `Edit ${selected.label}` : `Add ${selected.label}`}
        visible={open}
        onHide={() => { if (!saving) setOpen(false); }}
        modal
        draggable={false}
        className="app-dialog order-dialog"
        footer={
          <div>
            <Button type="button" label="Cancel" severity="secondary" outlined disabled={saving} onClick={() => setOpen(false)} />
            <Button type="button" label="Save" loading={saving} onClick={() => { const form = document.getElementById('order-master-form'); if (form instanceof HTMLFormElement) form.requestSubmit(); }} />
          </div>
        }
      >
        <form id="order-master-form" className="dialog-form" onSubmit={submit}>
          {dialogError && <p className="p-error dialog-error" role="alert">{dialogError}</p>}
          {selected.code && (
            <TextField label="Code" required value={editing?.code ?? ''} onChange={value => setEditing(current => current ? { ...current, code: value } : current)} placeholder="M" />
          )}
          <TextField label="Name" required value={editing?.name ?? ''} onChange={value => setEditing(current => current ? { ...current, name: value } : current)} placeholder={selected.label} />
          {selected.wpm && (
            <NumberField label="WPM" value={editing?.wpm ?? null} onChange={value => setEditing(current => current ? { ...current, wpm: value } : current)} placeholder="Optional" />
          )}
        </form>
      </Dialog>

      <div className="order-table-block">
        <div className="panel-header">
          <div className="panel-title">
            <h2>Masters</h2>
            <span className="search-box">
              <i className="pi pi-search" />
              <input type="text" placeholder="Search..." value={search} onChange={event => { setSearch(event.target.value); setTableFirst(0); }} />
            </span>
          </div>
          <div className="panel-header__actions">
            <select className="order-header-select" aria-label="Master" value={kind} onChange={event => { setKind(event.target.value as MasterKind); setSearch(''); setTableFirst(0); }}>
              {KINDS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <Button type="button" label="Add" icon="pi pi-plus" size="small" severity="secondary" onClick={openNew} />
          </div>
        </div>
        <div className="panel-table-wrap">
          <DataTable
            value={filtered}
            loading={loading}
            className="compact-table master-data-table"
            dataKey="id"
            paginator
            first={tableFirst}
            rows={12}
            rowsPerPageOptions={[12, 25, 50, 100]}
            paginatorTemplate={PAGINATOR}
            currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
            onPage={event => setTableFirst(event.first)}
            showGridlines
            emptyMessage="No records found."
          >
            <Column header="#" headerClassName="col-index" bodyClassName="col-index" body={(_, options) => tableFirst + (options.rowIndex ?? 0) + 1} />
            {selected.code && <Column field="code" header="Code" />}
            <Column field="name" header="Name" />
            {selected.wpm && <Column field="wpm" header="WPM" />}
            <Column
              header="Actions"
              headerClassName="col-actions"
              bodyClassName="col-actions"
              body={(row: MasterRecord) => (
                <>
                  <button type="button" className="icon-action edit" aria-label={`Edit ${row.name}`} onClick={() => { setEditing(row); setDialogError(''); setOpen(true); }}>
                    <i className="pi pi-pen-to-square" />
                  </button>
                  <button type="button" className="icon-action delete" aria-label={`Delete ${row.name}`} onClick={() => askRemove(row)}>
                    <i className="pi pi-trash" />
                  </button>
                </>
              )}
            />
          </DataTable>
        </div>
        <p className="table-note">{filtered.length === rows.length ? `${rows.length} entries` : `${filtered.length} of ${rows.length} entries match search`}</p>
      </div>
    </div>
  );
}
