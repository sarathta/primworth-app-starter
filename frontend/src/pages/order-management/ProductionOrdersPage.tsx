import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { NumberField, TextChoice, TextField } from './OrderFields';
import {
  deleteProductionOrder,
  EMPTY_LOOKUPS,
  getOrderLookups,
  getProductionOrders,
  updateProductionOrder,
  type OrderLookups,
  type ProductionOrder,
  type ProductionOrderUpdate,
} from '../../services/orderManagement';

const PAGE_SIZE = 100;
const TABLE_ROWS = 12;
const TABLE_ROW_OPTIONS = [12, 25, 50, 100];
const PAGINATOR = 'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';
const STATUSES = ['', 'Planning', 'Initial', 'Schedule', 'InProgress', 'Finish', 'Reject', 'Cobble'];

export default function ProductionOrdersPage() {
  const [rows, setRows] = useState<ProductionOrder[]>([]);
  const [status, setStatus] = useState('Planning');
  const [search, setSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(TABLE_ROWS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<ProductionOrder | null>(null);
  const [saving, setSaving] = useState(false);
  const [lookups, setLookups] = useState<OrderLookups>(EMPTY_LOOKUPS);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const first = await getProductionOrders(status, '', 1, PAGE_SIZE);
      const items = [...first.items];
      const pageCount = Math.ceil(first.total / PAGE_SIZE);
      for (let page = 2; page <= pageCount; page += 1) {
        const next = await getProductionOrders(status, '', page, PAGE_SIZE);
        items.push(...next.items);
      }
      setRows(items);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Could not load production orders.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!editing) return;
    void getOrderLookups().then(setLookups).catch(() => setLookups(EMPTY_LOOKUPS));
  }, [editing]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(row => [row.sequenceNumber, row.status, row.productionOrderNo, row.plannedTonnage, row.so, row.lineItemNo, row.materialCode, row.family, row.wpm, row.rollMode, row.size, row.productGrade, row.cutLength, row.billetType, row.billetDescription, row.standard, row.specialInstruction]
      .some(value => value != null && String(value).toLowerCase().includes(term)));
  }, [rows, search]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.family.trim()) { setError('Family is required.'); return; }
    if (!editing.size.trim()) { setError('Size is required.'); return; }
    if (!(Number(editing.cutLength) > 0)) { setError('Cut length is required.'); return; }
    setSaving(true);
    setError('');
    const body: ProductionOrderUpdate = {
      plannedTonnage: Number(editing.plannedTonnage),
      family: editing.family,
      size: editing.size,
      cutLength: Number(editing.cutLength),
      materialCode: editing.materialCode,
      productGrade: editing.productGrade,
      wpm: editing.wpm,
      rollMode: editing.rollMode,
      standard: editing.standard,
      specialInstruction: editing.specialInstruction,
      billetCode: editing.billetCode,
    };
    try {
      await updateProductionOrder(editing.id, body);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the production order.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(order: ProductionOrder) {
    setError('');
    try {
      await deleteProductionOrder(order.id);
      if (editing?.id === order.id) setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the production order.');
    }
  }

  function askRemove(order: ProductionOrder) {
    confirmDialog({
      message: `Delete production order ${order.productionOrderNo}?`,
      header: 'Delete confirmation',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: () => { void remove(order); },
    });
  }

  const note = filtered.length === rows.length
    ? `${rows.length} entries`
    : `${filtered.length} of ${rows.length} entries match search`;

  return (
    <div className="order-table-page">
      <ConfirmDialog />
      {error && <p className="order-table-alert" role="alert">{error}</p>}

      <div className="order-table-block">
        <div className="panel-header">
          <div className="panel-title">
            <h2>Production orders</h2>
            <span className="search-box">
              <i className="pi pi-search" />
              <input
                type="text"
                placeholder="Search..."
                value={search}
                onChange={event => { setSearch(event.target.value); setTableFirst(0); }}
              />
            </span>
          </div>
          <div className="panel-header__actions">
            <select
              className="order-header-select"
              aria-label="Status"
              value={status}
              onChange={event => { setStatus(event.target.value); setTableFirst(0); }}
            >
              {STATUSES.map(item => <option key={item || 'all'} value={item}>{item || 'All statuses'}</option>)}
            </select>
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
            rows={tableRows}
            rowsPerPageOptions={TABLE_ROW_OPTIONS}
            paginatorTemplate={PAGINATOR}
            currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
            onPage={event => { setTableFirst(event.first); setTableRows(event.rows); }}
            scrollable
            scrollHeight="flex"
            showGridlines
            emptyMessage="No records found."
            tableStyle={{ minWidth: '96rem' }}
          >
            <Column header="#" headerClassName="col-index" bodyClassName="col-index" body={(_, options) => tableFirst + (options.rowIndex ?? 0) + 1} />
            <Column field="sequenceNumber" header="Sequence" />
            <Column header="Status" body={(row: ProductionOrder) => <span className={row.status === 'Planning' ? 'badge-auto' : 'badge-pk'}>{row.status}</span>} />
            <Column field="productionOrderNo" header="PO" />
            <Column field="plannedTonnage" header="Target tons" />
            <Column field="so" header="SO" />
            <Column field="lineItemNo" header="SO line item" />
            <Column field="materialCode" header="Material code" />
            <Column field="family" header="Family" />
            <Column field="wpm" header="WPM" />
            <Column field="rollMode" header="Roll mode" />
            <Column field="size" header="Size" />
            <Column field="productGrade" header="Output grade" />
            <Column field="cutLength" header="Cut length" />
            <Column field="billetType" header="Billet type" />
            <Column field="billetDescription" header="Billet description" />
            <Column field="standard" header="Standard" />
            <Column field="specialInstruction" header="Special instruction" />
            <Column
              header="Actions"
              headerClassName="col-actions"
              bodyClassName="col-actions"
              body={(row: ProductionOrder) => row.status === 'Planning' ? (
                <>
                  <button type="button" className="icon-action edit" aria-label={`Edit ${row.productionOrderNo}`} onClick={() => setEditing(row)}>
                    <i className="pi pi-pen-to-square" />
                  </button>
                  <button type="button" className="icon-action delete" aria-label={`Delete ${row.productionOrderNo}`} onClick={() => askRemove(row)}>
                    <i className="pi pi-trash" />
                  </button>
                </>
              ) : null}
            />
          </DataTable>
        </div>
        <p className="table-note">{note}</p>
      </div>

      <Dialog
        header={editing ? `Edit ${editing.productionOrderNo}` : 'Edit production order'}
        visible={editing != null}
        onHide={() => { if (!saving) setEditing(null); }}
        modal
        draggable={false}
        className="app-dialog order-dialog"
        footer={
          <div>
            <Button type="button" label="Cancel" severity="secondary" outlined disabled={saving} onClick={() => setEditing(null)} />
            <Button type="button" label="Save" loading={saving} onClick={() => { const form = document.getElementById('edit-production-order'); if (form instanceof HTMLFormElement) form.requestSubmit(); }} />
          </div>
        }
      >
        {editing && (
          <form id="edit-production-order" className="dialog-form" onSubmit={save}>
            {error && <p className="p-error dialog-error" role="alert">{error}</p>}
            <NumberField label="Target tons" required value={editing.plannedTonnage} onChange={value => setEditing({ ...editing, plannedTonnage: value ?? 0 })} placeholder="0" />
            <TextChoice label="Family" required value={editing.family} options={lookups.families} onChange={value => setEditing({ ...editing, family: value })} placeholder="Select family" />
            <TextChoice label="Size" required value={editing.size} options={lookups.sizes} onChange={value => setEditing({ ...editing, size: value })} placeholder="Select size" />
            <NumberField label="Cut length" required value={editing.cutLength} onChange={value => setEditing({ ...editing, cutLength: value ?? 0 })} placeholder="0" />
            <TextChoice label="Output grade" value={editing.productGrade ?? ''} options={lookups.grades} onChange={value => setEditing({ ...editing, productGrade: value })} placeholder="Select grade" />
            <TextChoice label="Material code" value={editing.materialCode ?? ''} options={lookups.materialCodes} onChange={value => setEditing({ ...editing, materialCode: value })} placeholder="Select material code" />
            <NumberField label="WPM" value={editing.wpm} onChange={value => setEditing({ ...editing, wpm: value })} placeholder="Optional" />
            <TextChoice label="Roll mode" value={editing.rollMode ?? ''} options={lookups.rollModes} onChange={value => setEditing({ ...editing, rollMode: value })} placeholder="Select roll mode" />
            <TextChoice label="Billet code" value={editing.billetCode ?? ''} options={lookups.billetCodes} onChange={value => setEditing({ ...editing, billetCode: value })} placeholder="Select billet code" />
            <TextChoice label="Standard" value={editing.standard ?? ''} options={lookups.standards} onChange={value => setEditing({ ...editing, standard: value })} placeholder="Select standard" />
            <TextField label="Special instruction" value={editing.specialInstruction ?? ''} onChange={value => setEditing({ ...editing, specialInstruction: value })} placeholder="Optional" />
          </form>
        )}
      </Dialog>
    </div>
  );
}
