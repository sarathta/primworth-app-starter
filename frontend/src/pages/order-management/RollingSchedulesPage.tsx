import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import {
  deleteRollingSchedule,
  getRollingScheduleLookups,
  getRollingScheduleRecipes,
  getRollingSchedules,
  rebuildRollingSchedules,
  saveRollingSchedule,
  type RollingOrderLine,
  type RollingSchedule,
  type RollingScheduleLookups,
  type ScheduleRecipeOption,
} from '../../services/orderManagement';

const PAGE_SIZE = 100;
const TABLE_ROWS = 12;
const TABLE_ROW_OPTIONS = [12, 25, 50, 100];
const PAGINATOR = 'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';
const STATUSES = ['', 'Planning', 'Initial', 'Schedule', 'InProgress', 'Finish', 'Reject', 'Cobble'];

function when(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

interface ScheduleDraft {
  id: number | null;
  productId: number | null;
  grade: string | null;
  billetTypeId: number | null;
  recipeId: number | null;
  bdmSetupSpeed: number | null;
  tmSetupSpeed: number | null;
  tonnage: number | null;
}

const BLANK: ScheduleDraft = {
  id: null,
  productId: null,
  grade: null,
  billetTypeId: null,
  recipeId: null,
  bdmSetupSpeed: null,
  tmSetupSpeed: null,
  tonnage: null,
};

function orderList(orders: RollingOrderLine[]) {
  if (orders.length === 0) return <p className="rolling-orders__empty">No production orders.</p>;
  return (
    <div className="rolling-orders">
      <div className="rolling-orders__row rolling-orders__head">
        <span>PO</span>
        <span>SO</span>
        <span>SO line</span>
        <span>Target tons</span>
      </div>
      {orders.map(order => (
        <div className="rolling-orders__row" key={`${order.productionOrderNo}-${order.lineItemNo}`}>
          <span>{order.productionOrderNo}</span>
          <span>{order.salesOrderNo}</span>
          <span>{order.lineItemNo}</span>
          <span>{order.plannedTonnage}</span>
        </div>
      ))}
    </div>
  );
}

export default function RollingSchedulesPage() {
  const [rows, setRows] = useState<RollingSchedule[]>([]);
  const [status, setStatus] = useState('Planning');
  const [family, setFamily] = useState('');
  const [search, setSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(TABLE_ROWS);
  const [expanded, setExpanded] = useState<Record<string, boolean> | undefined>();
  const [loading, setLoading] = useState(true);
  const [rebuilding, setRebuilding] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [lookups, setLookups] = useState<RollingScheduleLookups>({ products: [], grades: [], billets: [] });
  const [recipes, setRecipes] = useState<ScheduleRecipeOption[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const lookupsReady = useRef(false);
  const lookupsRef = useRef(lookups);
  const recipeRequest = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const first = await getRollingSchedules(status, '', 1, PAGE_SIZE);
      const items = [...first.items];
      const pageCount = Math.ceil(first.total / PAGE_SIZE);
      for (let page = 2; page <= pageCount; page += 1) {
        const next = await getRollingSchedules(status, '', page, PAGE_SIZE);
        items.push(...next.items);
      }
      setRows(items);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Could not load rolling schedules.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { void load(); }, [load]);

  const families = useMemo(
    () => [...new Set(rows.map(row => row.family))].sort((left, right) => left.localeCompare(right)),
    [rows],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(row => {
      if (family && row.family !== family) return false;
      if (!term) return true;
      return [row.sequenceNumber, row.status, row.family, row.billetGrade, row.billetType, row.recipeName, row.tonnage, row.plannedBilletCount, row.noOfPo]
        .some(value => value != null && String(value).toLowerCase().includes(term));
    });
  }, [rows, family, search]);

  async function ensureLookups() {
    if (lookupsReady.current) return lookupsRef.current;
    const next = await getRollingScheduleLookups();
    lookupsRef.current = next;
    setLookups(next);
    lookupsReady.current = true;
    return next;
  }

  async function loadRecipes(productId: number | null, keepRecipeId: number | null) {
    const request = ++recipeRequest.current;
    if (!productId) {
      setRecipes([]);
      return;
    }
    setRecipesLoading(true);
    try {
      const list = await getRollingScheduleRecipes(productId);
      if (request !== recipeRequest.current) return;
      setRecipes(list);
      setDraft(current => {
        if (!current || current.productId !== productId) return current;
        const recipeId = keepRecipeId != null && list.some(recipe => recipe.id === keepRecipeId) ? keepRecipeId : null;
        return { ...current, recipeId };
      });
    } catch (err) {
      if (request !== recipeRequest.current) return;
      setRecipes([]);
      setDialogError(err instanceof Error ? err.message : 'Could not load recipes.');
    } finally {
      if (request === recipeRequest.current) setRecipesLoading(false);
    }
  }

  async function openNew() {
    setDialogError('');
    setRecipes([]);
    setDraft({ ...BLANK });
    try {
      await ensureLookups();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Could not load products.');
    }
  }

  async function openEdit(row: RollingSchedule, event: MouseEvent) {
    event.stopPropagation();
    setDialogError('');
    setSaving(false);
    try {
      const next = await ensureLookups();
      const sameFamily = next.products.filter(product => product.family === row.family);
      const productId = row.productId && next.products.some(product => product.id === row.productId)
        ? row.productId
        : sameFamily.find(product => product.grade && product.grade === row.billetGrade)?.id ?? sameFamily[0]?.id ?? null;
      setDraft({
        id: row.id,
        productId,
        grade: row.billetGrade,
        billetTypeId: row.billetTypeId,
        recipeId: row.recipeId,
        bdmSetupSpeed: row.bdmSetupSpeed || null,
        tmSetupSpeed: row.tmSetupSpeed || null,
        tonnage: row.tonnage,
      });
      await loadRecipes(productId, row.recipeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the rolling schedule.');
    }
  }

  function askRemove(row: RollingSchedule, event: MouseEvent) {
    event.stopPropagation();
    confirmDialog({
      message: `Delete sequence ${row.sequenceNumber}? Production orders on it will no longer point at this schedule.`,
      header: 'Delete',
      icon: 'pi pi-exclamation-triangle',
      acceptClassName: 'p-button-danger',
      accept: () => {
        void deleteRollingSchedule(row.id).then(load).catch(err => setError(err instanceof Error ? err.message : 'Could not delete.'));
      },
    });
  }

  function chooseProduct(productId: number | null) {
    setDraft(current => current ? { ...current, productId, recipeId: null } : current);
    void loadRecipes(productId, null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    if (!draft.productId) { setDialogError('Product is required.'); return; }
    setSaving(true);
    setDialogError('');
    try {
      await saveRollingSchedule({
        productId: draft.productId,
        grade: draft.grade,
        billetTypeId: draft.billetTypeId,
        recipeId: draft.recipeId,
        bdmSetupSpeed: draft.bdmSetupSpeed,
        tmSetupSpeed: draft.tmSetupSpeed,
        tonnage: draft.tonnage,
      }, draft.id || undefined);
      setDraft(null);
      await load();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  async function rebuild() {
    setRebuilding(true);
    setError('');
    setNotice('');
    try {
      const result = await rebuildRollingSchedules();
      setNotice(`Joined ${result.joined}, created ${result.created}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rebuild rolling schedules.');
    } finally {
      setRebuilding(false);
    }
  }

  const note = filtered.length === rows.length
    ? `${rows.length} entries`
    : `${filtered.length} of ${rows.length} entries match search`;
  const productOptions = lookups.products.map(product => ({
    ...product,
    label: lookups.products.filter(item => item.name === product.name).length > 1 ? `${product.name} · ${product.family}` : product.name,
  }));

  return (
    <div className="order-table-page">
      <ConfirmDialog />
      {/* {error && <p className="order-table-alert" role="alert">{error}</p>} */}
      {notice && <p className="order-table-intro">{notice}</p>}
      <Dialog
        header={
          <span className="schedule-dialog-title">
            <span className="schedule-dialog-mark" aria-hidden="true"><i className="pi pi-bars" /></span>
            {draft?.id ? 'Edit Rolling Schedule' : 'Add Rolling Schedule'}
          </span>
        }
        visible={draft != null}
        onHide={() => { if (!saving) setDraft(null); }}
        modal
        draggable={false}
        className="app-dialog rolling-schedule-dialog"
        footer={
          <div>
            <Button type="button" label="Cancel" icon="pi pi-times" severity="secondary" outlined disabled={saving} onClick={() => setDraft(null)} />
            <Button type="button" label={draft?.id ? 'Save' : 'Add'} icon="pi pi-check" loading={saving} onClick={() => { const form = document.getElementById('rolling-schedule-form'); if (form instanceof HTMLFormElement) form.requestSubmit(); }} />
          </div>
        }
      >
        <form id="rolling-schedule-form" className="dialog-form" onSubmit={event => { void submit(event); }}>
          {dialogError && <p className="p-error dialog-error span-2" role="alert">{dialogError}</p>}
          <label className="span-2">
            <span>Product <span className="required">*</span></span>
            <Dropdown
              value={draft?.productId ?? null}
              options={productOptions}
              optionLabel="label"
              optionValue="id"
              onChange={event => chooseProduct(event.value ?? null)}
              placeholder="Select"
              filter
              appendTo={document.body}
              className="w-full"
            />
          </label>
          <label>
            <span>Grade</span>
            <Dropdown
              value={draft?.grade ?? null}
              options={lookups.grades}
              optionLabel="name"
              optionValue="name"
              onChange={event => setDraft(current => current ? { ...current, grade: event.value ?? null } : current)}
              placeholder="Select"
              showClear
              filter={lookups.grades.length > 6}
              appendTo={document.body}
              className="w-full"
            />
          </label>
          <label>
            <span>Billet</span>
            <Dropdown
              value={draft?.billetTypeId ?? null}
              options={lookups.billets}
              optionLabel="name"
              optionValue="id"
              onChange={event => setDraft(current => current ? { ...current, billetTypeId: event.value ?? null } : current)}
              placeholder="Select"
              showClear
              filter={lookups.billets.length > 6}
              appendTo={document.body}
              className="w-full"
            />
          </label>
          <label className="span-2">
            <span>Recipe</span>
            <Dropdown
              value={draft?.recipeId ?? null}
              options={recipes}
              optionLabel="name"
              optionValue="id"
              onChange={event => setDraft(current => current ? { ...current, recipeId: event.value ?? null } : current)}
              placeholder="Select"
              showClear
              filter
              loading={recipesLoading}
              disabled={!draft?.productId}
              appendTo={document.body}
              className="w-full"
              emptyMessage={draft?.productId ? 'Recipe not available' : 'Select a product'}
            />
          </label>
          <label className="span-2">
            <span className="field-label">Tonnage <i className="pi pi-info-circle field-info" title="Planned tonnage for this rolling schedule." /></span>
            <InputNumber
              value={draft?.tonnage ?? null}
              onValueChange={event => setDraft(current => current ? { ...current, tonnage: event.value ?? null } : current)}
              min={0}
              maxFractionDigits={6}
              placeholder=""
              className="w-full"
              inputClassName="w-full"
            />
          </label>
        </form>
      </Dialog>

      <div className="order-table-block">
        <div className="panel-header">
          <div className="panel-title">
            <h2>Rolling schedules</h2>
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
              onChange={event => { setStatus(event.target.value); setTableFirst(0); setExpanded(undefined); }}
            >
              {STATUSES.map(item => <option key={item || 'all'} value={item}>{item || 'All statuses'}</option>)}
            </select>
            <select
              className="order-header-select"
              aria-label="Family"
              value={family}
              onChange={event => { setFamily(event.target.value); setTableFirst(0); }}
            >
              <option value="">All families</option>
              {families.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
            <Button type="button" label="Refresh" icon="pi pi-refresh" loading={rebuilding} onClick={() => { void rebuild(); }} />
            <Button type="button" label="Add" icon="pi pi-plus" onClick={() => { void openNew(); }} />
          </div>
        </div>
        <div className="panel-table-wrap">
          <DataTable
            value={filtered}
            loading={loading}
            className="compact-table master-data-table"
            dataKey="id"
            expandedRows={expanded}
            onRowToggle={event => setExpanded(event.data as Record<string, boolean>)}
            rowExpansionTemplate={(row: RollingSchedule) => orderList(row.orders)}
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
            tableStyle={{ minWidth: '72rem' }}
          >
            <Column expander style={{ width: '3rem' }} />
            <Column header="#" headerClassName="col-index" bodyClassName="col-index" body={(_, options) => tableFirst + (options.rowIndex ?? 0) + 1} />
            <Column field="sequenceNumber" header="Sequence" />
            <Column header="Status" body={(row: RollingSchedule) => <span className={row.status === 'Planning' ? 'badge-auto' : 'badge-pk'}>{row.status}</span>} />
            <Column field="family" header="Family" />
            <Column field="billetGrade" header="Billet grade" />
            <Column field="billetType" header="Billet type" />
            <Column field="recipeName" header="Recipe" body={(row: RollingSchedule) => row.recipeName ?? ''} />
            <Column field="tonnage" header="Tonnage" />
            <Column field="plannedBilletCount" header="Planned billets" />
            <Column field="noOfPo" header="Number of POs" />
            <Column header="Start" body={(row: RollingSchedule) => when(row.startTime)} />
            <Column header="End" body={(row: RollingSchedule) => when(row.endTime)} />
            <Column
              header="Actions"
              headerClassName="col-actions"
              bodyClassName="col-actions"
              body={(row: RollingSchedule) => (
                <>
                  <button type="button" className="icon-action edit" aria-label={`Edit sequence ${row.sequenceNumber}`} onClick={event => { void openEdit(row, event); }}>
                    <i className="pi pi-pen-to-square" />
                  </button>
                  <button type="button" className="icon-action delete" aria-label={`Delete sequence ${row.sequenceNumber}`} onClick={event => askRemove(row, event)}>
                    <i className="pi pi-trash" />
                  </button>
                </>
              )}
            />
          </DataTable>
        </div>
        <p className="table-note">{note}</p>
      </div>
    </div>
  );
}
