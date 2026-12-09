import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { ActionChoice, NumberField, TextChoice, TextField } from './OrderFields';
import {
  createProductionOrder,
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

interface ScheduleDraft {
  id: number | null;
  productionOrderNo: string;
  salesOrderNo: string;
  lineItemNo: number;
  customer: string;
  family: string;
  grade: string;
  size: string;
  tons: number;
  cutLength: number;
  materialCode: string;
  wpm: number | null;
  rollMode: string;
  billetCode: string;
  standard: string;
  specialInstruction: string;
  actionFlag: 'C' | 'M' | 'D';
}

function draftFrom(row: ProductionOrder): ScheduleDraft {
  return {
    id: row.id,
    productionOrderNo: row.productionOrderNo,
    salesOrderNo: row.so,
    lineItemNo: row.lineItemNo,
    customer: row.customer ?? '',
    family: row.family,
    grade: row.productGrade ?? '',
    size: row.size,
    tons: row.plannedTonnage,
    cutLength: row.cutLength,
    materialCode: row.materialCode ?? '',
    wpm: row.wpm,
    rollMode: row.rollMode ?? '',
    billetCode: row.billetCode ?? '',
    standard: row.standard ?? '',
    specialInstruction: row.specialInstruction ?? '',
    actionFlag: 'M',
  };
}

const BLANK: ScheduleDraft = {
  id: null,
  productionOrderNo: '',
  salesOrderNo: '',
  lineItemNo: 10,
  customer: '',
  family: '',
  grade: '',
  size: '',
  tons: 0,
  cutLength: 0,
  materialCode: '',
  wpm: null,
  rollMode: '',
  billetCode: '',
  standard: '',
  specialInstruction: '',
  actionFlag: 'C',
};

export default function ProductionOrdersPage() {
  const [rows, setRows] = useState<ProductionOrder[]>([]);
  const [status, setStatus] = useState('Planning');
  const [search, setSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(TABLE_ROWS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [selected, setSelected] = useState<ProductionOrder | null>(null);
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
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
    if (!draft) return;
    void getOrderLookups().then(setLookups).catch(() => setLookups(EMPTY_LOOKUPS));
  }, [draft]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(row => [row.sequenceNumber, row.rollingScheduleSequence, row.status, row.productionOrderNo, row.plannedTonnage, row.so, row.lineItemNo, row.materialCode, row.family, row.wpm, row.rollMode, row.size, row.productGrade, row.cutLength, row.billetType, row.billetDescription, row.standard, row.specialInstruction]
      .some(value => value != null && String(value).toLowerCase().includes(term)));
  }, [rows, search]);

  function openAdd() {
    setDialogError('');
    setDraft({ ...BLANK });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    if ((draft.id != null || draft.actionFlag === 'C') && !draft.productionOrderNo.trim()) { setDialogError('PO number is required.'); return; }
    if (!draft.salesOrderNo.trim()) { setDialogError('Sales order is required.'); return; }
    if (!draft.family.trim()) { setDialogError('Family is required.'); return; }
    if (!draft.size.trim()) { setDialogError('Size is required.'); return; }
    if (!(Number(draft.cutLength) > 0)) { setDialogError('Cut length is required.'); return; }
    setSaving(true);
    setDialogError('');
    try {
      if (draft.id == null) {
        const result = await createProductionOrder({
          productionOrderNo: draft.productionOrderNo.trim(),
          salesOrderNo: draft.salesOrderNo.trim(),
          lineItemNo: Number(draft.lineItemNo),
          customer: draft.customer,
          family: draft.family,
          grade: draft.grade,
          size: draft.size,
          tons: Number(draft.tons),
          cutLength: Number(draft.cutLength),
          materialCode: draft.materialCode,
          wpm: draft.wpm,
          rollMode: draft.rollMode,
          billetCode: draft.billetCode,
          standard: draft.standard,
          specialInstruction: draft.specialInstruction,
          actionFlag: draft.actionFlag,
        });
        if (!result.success) { setDialogError(result.message); return; }
      } else {
        const body: ProductionOrderUpdate = {
          productionOrderNo: draft.productionOrderNo.trim(),
          salesOrderNo: draft.salesOrderNo.trim(),
          lineItemNo: Number(draft.lineItemNo),
          customer: draft.customer,
          plannedTonnage: Number(draft.tons),
          family: draft.family,
          size: draft.size,
          cutLength: Number(draft.cutLength),
          materialCode: draft.materialCode,
          productGrade: draft.grade,
          wpm: draft.wpm,
          rollMode: draft.rollMode,
          standard: draft.standard,
          specialInstruction: draft.specialInstruction,
          billetCode: draft.billetCode,
        };
        await updateProductionOrder(draft.id, body);
      }
      setDraft(null);
      setSelected(null);
      await load();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Could not save the production order.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(order: ProductionOrder) {
    setError('');
    try {
      await deleteProductionOrder(order.id);
      if (draft?.id === order.id) setDraft(null);
      if (selected?.id === order.id) setSelected(null);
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
      {/* {error && <p className="order-table-alert" role="alert">{error}</p>} */}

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
              onChange={event => { setStatus(event.target.value); setTableFirst(0); setSelected(null); }}
            >
              {STATUSES.map(item => <option key={item || 'all'} value={item}>{item || 'All statuses'}</option>)}
            </select>
            <Button type="button" label="Add" icon="pi pi-plus" size="small" severity="secondary" onClick={openAdd} />
          </div>
        </div>
        <div className="panel-table-wrap">
          <DataTable
            value={filtered}
            loading={loading}
            className="compact-table master-data-table"
            dataKey="id"
            selection={selected}
            onSelectionChange={event => setSelected(event.value as ProductionOrder)}
            selectionMode="single"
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
            {/* <Column field="rollingScheduleSequence" header="Rolling schedule" /> */}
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
            <Column header="Status" body={(row: ProductionOrder) => <span className={row.status === 'Planning' ? 'badge-auto' : 'badge-pk'}>{row.status}</span>} />
            <Column
              header="Actions"
              headerClassName="col-actions"
              bodyClassName="col-actions"
              body={(row: ProductionOrder) => row.status === 'Planning' ? (
                <>
                  <button type="button" className="icon-action edit" aria-label={`Edit ${row.productionOrderNo}`} onClick={() => { setSelected(row); setError(''); setDialogError(''); setDraft(draftFrom(row)); }}>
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
        header={draft?.id == null ? 'Production schedule' : `Edit ${draft.productionOrderNo}`}
        visible={draft != null}
        onHide={() => { if (!saving) { setDraft(null); setDialogError(''); } }}
        modal
        draggable={false}
        className="app-dialog order-dialog"
        footer={
          <div>
            <Button type="button" label="Cancel" severity="secondary" outlined disabled={saving} onClick={() => { setDraft(null); setDialogError(''); }} />
            <Button type="button" label="Save" loading={saving} onClick={() => { const form = document.getElementById('production-schedule-form'); if (form instanceof HTMLFormElement) form.requestSubmit(); }} />
          </div>
        }
      >
        {draft && (
          <form id="production-schedule-form" className="dialog-form" onSubmit={save}>
            {dialogError && <p className="p-error dialog-error" role="alert">{dialogError}</p>}
            <TextField label="PO number" required={draft.id != null || draft.actionFlag === 'C'} value={draft.productionOrderNo} onChange={value => setDraft({ ...draft, productionOrderNo: value })} placeholder="PO number" />
            <TextChoice label="Sales order" required value={draft.salesOrderNo} options={lookups.salesOrderNos} onChange={value => setDraft({ ...draft, salesOrderNo: value })} placeholder="Select sales order" />
            <NumberField label="Line item" required value={draft.lineItemNo} onChange={value => setDraft({ ...draft, lineItemNo: value ?? 0 })} placeholder="10" />
            <TextChoice label="Customer" value={draft.customer} options={lookups.customers} onChange={value => setDraft({ ...draft, customer: value })} placeholder="Select customer" />
            <TextChoice label="Family" required value={draft.family} options={lookups.families} onChange={value => setDraft({ ...draft, family: value })} placeholder="Select family" />
            <TextChoice label="Grade" value={draft.grade} options={lookups.grades} onChange={value => setDraft({ ...draft, grade: value })} placeholder="Select grade" />
            <TextChoice label="Size" required value={draft.size} options={lookups.sizes} onChange={value => setDraft({ ...draft, size: value })} placeholder="Select size" />
            <NumberField label="Tons" required value={draft.tons} onChange={value => setDraft({ ...draft, tons: value ?? 0 })} placeholder="0" />
            <NumberField label="Cut length" required value={draft.cutLength} onChange={value => setDraft({ ...draft, cutLength: value ?? 0 })} placeholder="0" />
            <TextChoice label="Material code" value={draft.materialCode} options={lookups.materialCodes} onChange={value => setDraft({ ...draft, materialCode: value })} placeholder="Select material code" />
            <NumberField label="WPM" value={draft.wpm} onChange={value => setDraft({ ...draft, wpm: value })} placeholder="Optional" />
            <TextChoice label="Roll mode" value={draft.rollMode} options={lookups.rollModes} onChange={value => setDraft({ ...draft, rollMode: value })} placeholder="Select roll mode" />
            <TextChoice label="Billet code" value={draft.billetCode} options={lookups.billetCodes} onChange={value => setDraft({ ...draft, billetCode: value })} placeholder="Select billet code" />
            <TextChoice label="Standard" value={draft.standard} options={lookups.standards} onChange={value => setDraft({ ...draft, standard: value })} placeholder="Select standard" />
            <TextField label="Special instruction" value={draft.specialInstruction} onChange={value => setDraft({ ...draft, specialInstruction: value })} placeholder="Optional" />
            {draft.id == null && <ActionChoice value={draft.actionFlag} onChange={value => setDraft({ ...draft, actionFlag: value })} />}
          </form>
        )}
      </Dialog>
    </div>
  );
}
