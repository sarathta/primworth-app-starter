import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import * as XLSX from 'xlsx-js-style';
import { ActionChoice, NumberField, TextChoice, TextField } from './OrderFields';
import {
  EMPTY_LOOKUPS,
  getOrderLookups,
  getSalesOrders,
  postSalesOrders,
  uploadSalesOrders,
  type OrderLookups,
  type SalesOrderInput,
  type SalesOrderRow,
} from '../../services/orderManagement';

const PAGE_SIZE = 100;
const TABLE_ROWS = 12;
const TABLE_ROW_OPTIONS = [12, 25, 50, 100];
const PAGINATOR = 'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';
const TEMPLATE_HEADERS = [
  'Sales order', 'Line item', 'Customer', 'Family', 'Grade', 'Size', 'Tons', 'Cut length',
  'Material code', 'WPM', 'Roll mode', 'Billet code', 'Standard', 'Special instruction', 'Action',
];

const EMPTY: SalesOrderInput = {
  salesOrderNo: '',
  lineItemNo: 10,
  customer: '',
  materialCode: '',
  family: '',
  grade: '',
  size: '',
  wpm: null,
  rollMode: '',
  cutLength: 0,
  tons: 0,
  standard: '',
  specialInstruction: '',
  billetCode: '',
  productId: '',
  actionFlag: 'C',
};

export default function OrdersPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<SalesOrderRow[]>([]);
  const [draft, setDraft] = useState<SalesOrderInput>(EMPTY);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(TABLE_ROWS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [lookups, setLookups] = useState<OrderLookups>(EMPTY_LOOKUPS);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const first = await getSalesOrders('', 1, PAGE_SIZE);
      const lines = [...first.items];
      const pageCount = Math.ceil(first.total / PAGE_SIZE);
      for (let page = 2; page <= pageCount; page += 1) {
        const next = await getSalesOrders('', page, PAGE_SIZE);
        lines.push(...next.items);
      }
      setRows(lines);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Could not load sales orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function closeReceive() {
    if (saving) return;
    setReceiveOpen(false);
    setDialogError('');
  }

  useEffect(() => {
    if (!receiveOpen) return;
    void getOrderLookups().then(setLookups).catch(() => setLookups(EMPTY_LOOKUPS));
  }, [receiveOpen]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(row => [row.salesOrderNo, row.lineItemNo, row.customer, row.family, row.grade, row.size, row.tons, row.cutLength, row.materialCode, row.productionOrderNo, row.status]
      .some(value => value != null && String(value).toLowerCase().includes(term)));
  }, [rows, search]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.salesOrderNo.trim()) { setDialogError('Sale order is required.'); return; }
    if (!draft.family.trim()) { setDialogError('Family is required.'); return; }
    if (!draft.size.trim()) { setDialogError('Size is required.'); return; }
    if (!(Number(draft.cutLength) > 0)) { setDialogError('Cut length is required.'); return; }
    setSaving(true);
    setDialogError('');
    try {
      const body: SalesOrderInput = {
        ...draft,
        lineItemNo: Number(draft.lineItemNo),
        tons: Number(draft.tons),
        cutLength: Number(draft.cutLength),
        wpm: draft.wpm == null ? null : Number(draft.wpm),
      };
      const next = await postSalesOrders(body);
      const failed = next.find(item => !item.success);
      if (failed) {
        setDialogError(failed.message);
      } else {
        setDraft(EMPTY);
        setReceiveOpen(false);
      }
      await load();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Could not submit the sales order.');
    } finally {
      setSaving(false);
    }
  }

  function exportTemplate() {
    const sheet = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS]);
    const textColumns = new Set([0, 2, 3, 4, 5, 8, 10, 11, 12, 13, 14]);
    for (let row = 1; row <= 200; row += 1) {
      textColumns.forEach(column => {
        sheet[XLSX.utils.encode_cell({ r: row, c: column })] = { t: 's', v: '', z: '@' };
      });
    }
    sheet['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 200, c: TEMPLATE_HEADERS.length - 1 } });
    sheet['!cols'] = TEMPLATE_HEADERS.map(header => ({ wch: Math.max(header.length + 2, 16) }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Sales orders');
    XLSX.writeFile(book, 'SalesOrderTemplate.xlsx');
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError('Import an Excel file (.xlsx).');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const next = await uploadSalesOrders(file);
      const failed = next.filter(item => !item.success);
      setError(failed.map(item => item.message).filter(Boolean).join(' '));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the file.');
    } finally {
      setSaving(false);
    }
  }

  const note = filtered.length === rows.length
    ? `${rows.length} entries`
    : `${filtered.length} of ${rows.length} entries match search`;

  return (
    <div className="order-table-page">
      {/* {error && <p className="order-table-alert" role="alert">{error}</p>} */}

      <Dialog
        header="Sale order"
        visible={receiveOpen}
        onHide={closeReceive}
        modal
        draggable={false}
        className="app-dialog order-dialog"
        footer={
          <div>
            <Button type="button" label="Cancel" severity="secondary" outlined disabled={saving} onClick={closeReceive} />
            <Button type="button" label="Save" loading={saving} onClick={() => { const form = document.getElementById('receive-sales-order'); if (form instanceof HTMLFormElement) form.requestSubmit(); }} />
          </div>
        }
      >
        <form id="receive-sales-order" className="dialog-form" onSubmit={submit}>
          {dialogError && <p className="p-error dialog-error" role="alert">{dialogError}</p>}
          <TextChoice label="Sale order" required value={draft.salesOrderNo} options={lookups.salesOrderNos} onChange={value => setDraft({ ...draft, salesOrderNo: value })} placeholder="Select sales order" />
          <NumberField label="Line item" required value={draft.lineItemNo} onChange={value => setDraft({ ...draft, lineItemNo: value ?? 0 })} placeholder="10" />
          <TextChoice label="Customer" value={draft.customer ?? ''} options={lookups.customers} onChange={value => setDraft({ ...draft, customer: value })} placeholder="Select customer" />
          <TextChoice label="Family" required value={draft.family} options={lookups.families} onChange={value => setDraft({ ...draft, family: value })} placeholder="Select family" />
          <TextChoice label="Grade" value={draft.grade ?? ''} options={lookups.grades} onChange={value => setDraft({ ...draft, grade: value })} placeholder="Select grade" />
          <TextChoice label="Size" required value={draft.size} options={lookups.sizes} onChange={value => setDraft({ ...draft, size: value })} placeholder="Select size" />
          <NumberField label="Tons" required value={draft.tons} onChange={value => setDraft({ ...draft, tons: value ?? 0 })} placeholder="0" />
          <NumberField label="Cut length" required value={draft.cutLength} onChange={value => setDraft({ ...draft, cutLength: value ?? 0 })} placeholder="0" />
          <TextChoice label="Material code" value={draft.materialCode ?? ''} options={lookups.materialCodes} onChange={value => setDraft({ ...draft, materialCode: value })} placeholder="Select material code" />
          <NumberField label="WPM" value={draft.wpm ?? null} onChange={value => setDraft({ ...draft, wpm: value })} placeholder="Optional" />
          <TextChoice label="Roll mode" value={draft.rollMode ?? ''} options={lookups.rollModes} onChange={value => setDraft({ ...draft, rollMode: value })} placeholder="Select roll mode" />
          <TextChoice label="Billet code" value={draft.billetCode ?? ''} options={lookups.billetCodes} onChange={value => setDraft({ ...draft, billetCode: value })} placeholder="Select billet code" />
          <TextChoice label="Standard" value={draft.standard ?? ''} options={lookups.standards} onChange={value => setDraft({ ...draft, standard: value })} placeholder="Select standard" />
          <TextField label="Special instruction" value={draft.specialInstruction ?? ''} onChange={value => setDraft({ ...draft, specialInstruction: value })} placeholder="Optional" />
          <ActionChoice value={draft.actionFlag} onChange={value => setDraft({ ...draft, actionFlag: value })} />
        </form>
      </Dialog>

      <div className="order-table-block">
        <div className="panel-header">
          <div className="panel-title">
            <h2>Sale orders</h2>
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
            <Button
              type="button"
              icon="pi pi-file-excel"
              size="small"
              severity="secondary"
              outlined
              aria-label="Export"
              tooltip="Export"
              tooltipOptions={{ position: 'top', appendTo: document.body }}
              onClick={exportTemplate}
            />
            <Button
              type="button"
              icon="pi pi-upload"
              size="small"
              severity="secondary"
              outlined
              loading={saving}
              aria-label="Import"
              tooltip="Import"
              tooltipOptions={{ position: 'top', appendTo: document.body }}
              onClick={() => fileRef.current?.click()}
            />
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              hidden
              onChange={event => { void onFile(event.target.files?.[0]); event.currentTarget.value = ''; }}
            />
            <Button
              type="button"
              label="Add"
              icon="pi pi-plus"
              size="small"
              severity="secondary"
              onClick={() => { setDialogError(''); setReceiveOpen(true); }}
            />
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
            showGridlines
            emptyMessage="No records found."
          >
            <Column header="#" headerClassName="col-index" bodyClassName="col-index" body={(_, options) => tableFirst + (options.rowIndex ?? 0) + 1} />
            <Column field="salesOrderNo" header="SO" />
            <Column field="lineItemNo" header="Line" />
            <Column field="customer" header="Customer" />
            <Column field="family" header="Family" />
            <Column field="grade" header="Grade" />
            <Column field="size" header="Size" />
            <Column field="tons" header="Tons" />
            <Column field="cutLength" header="Cut length" />
            <Column field="status" header="Status" />
            <Column field="productionOrderNo" header="Generated PO" />
          </DataTable>
        </div>
        <p className="table-note">{note}</p>
      </div>
    </div>
  );
}
