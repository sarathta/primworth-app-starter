import { useCallback, useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { NumberField, TextField } from './OrderFields';
import {
  deleteRecipe,
  getRecipe,
  getRecipeLookups,
  getRecipes,
  saveRecipe,
  type MasterRecord,
  type RecipeDetail,
  type RecipeRow,
} from '../../services/orderManagement';

const PAGE_SIZE = 100;
const TABLE_ROWS = 12;
const TABLE_ROW_OPTIONS = [12, 25, 50, 100];
const PAGINATOR = 'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';

interface RecipeDraft {
  id: number | null;
  name: string;
  description: string;
  productFamilyId: number | null;
  billetTypeId: number | null;
  billetGrade: string;
  bdmSetupSpeed: number | null;
  tmSetupSpeed: number | null;
  isActive: boolean;
}

const BLANK: RecipeDraft = {
  id: null,
  name: '',
  description: '',
  productFamilyId: null,
  billetTypeId: null,
  billetGrade: '',
  bdmSetupSpeed: 0,
  tmSetupSpeed: 0,
  isActive: true,
};

export default function RecipesPage() {
  const [rows, setRows] = useState<RecipeRow[]>([]);
  const [family, setFamily] = useState('');
  const [billetGrade, setBilletGrade] = useState('');
  const [appliedFamily, setAppliedFamily] = useState('');
  const [appliedGrade, setAppliedGrade] = useState('');
  const [search, setSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(TABLE_ROWS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<RecipeDetail | null>(null);
  const [opening, setOpening] = useState(false);
  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [families, setFamilies] = useState<MasterRecord[]>([]);
  const [billetTypes, setBilletTypes] = useState<MasterRecord[]>([]);
  const lookupsReady = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const first = await getRecipes(appliedFamily, appliedGrade, 1, PAGE_SIZE);
      const items = [...first.items];
      const pageCount = Math.ceil(first.total / PAGE_SIZE);
      for (let page = 2; page <= pageCount; page += 1) {
        const next = await getRecipes(appliedFamily, appliedGrade, page, PAGE_SIZE);
        items.push(...next.items);
      }
      setRows(items);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Could not load recipes.');
    } finally {
      setLoading(false);
    }
  }, [appliedFamily, appliedGrade]);

  useEffect(() => { void load(); }, [load]);

  const term = search.trim().toLowerCase();
  const filtered = term
    ? rows.filter(row => [row.name, row.family, row.billetGrade, row.billetType, row.bdmSetupSpeed, row.tmSetupSpeed, row.rollingScheduleCount]
      .some(value => value != null && String(value).toLowerCase().includes(term)))
    : rows;

  async function ensureLookups() {
    if (lookupsReady.current) return;
    const lookups = await getRecipeLookups();
    setFamilies(lookups.families);
    setBilletTypes(lookups.billetTypes);
    lookupsReady.current = true;
  }

  async function open(row: RecipeRow) {
    setOpening(true);
    setError('');
    try {
      setDetail(await getRecipe(row.id));
    } catch (err) {
      setDetail(null);
      setError(err instanceof Error ? err.message : 'Could not load the recipe.');
    } finally {
      setOpening(false);
    }
  }

  async function openNew() {
    setDialogError('');
    setDraft({ ...BLANK });
    try {
      await ensureLookups();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Could not load families.');
    }
  }

  async function openEdit(row: RecipeRow, event: MouseEvent) {
    event.stopPropagation();
    setDialogError('');
    setOpening(true);
    try {
      const [recipe] = await Promise.all([getRecipe(row.id), ensureLookups()]);
      setDraft({
        id: recipe.id,
        name: recipe.name,
        description: recipe.description ?? '',
        productFamilyId: recipe.productFamilyId,
        billetTypeId: recipe.billetTypeId,
        billetGrade: recipe.billetGrade ?? '',
        bdmSetupSpeed: recipe.bdmSetupSpeed,
        tmSetupSpeed: recipe.tmSetupSpeed,
        isActive: recipe.isActive,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the recipe.');
    } finally {
      setOpening(false);
    }
  }

  function askRemove(row: RecipeRow, event: MouseEvent) {
    event.stopPropagation();
    confirmDialog({
      message: `Delete ${row.name}? Rolling schedules using it will no longer point at this recipe.`,
      header: 'Delete',
      icon: 'pi pi-exclamation-triangle',
      acceptClassName: 'p-button-danger',
      accept: () => {
        void deleteRecipe(row.id).then(load).catch(err => setError(err instanceof Error ? err.message : 'Could not delete.'));
      },
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    if (!draft.name.trim()) { setDialogError('Name is required.'); return; }
    setSaving(true);
    setDialogError('');
    try {
      await saveRecipe({
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        productFamilyId: draft.productFamilyId,
        billetTypeId: draft.billetTypeId,
        billetGrade: draft.billetGrade.trim() || null,
        bdmSetupSpeed: draft.bdmSetupSpeed ?? 0,
        tmSetupSpeed: draft.tmSetupSpeed ?? 0,
        isActive: draft.isActive,
      }, draft.id || undefined);
      setDraft(null);
      await load();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  function applyFilters() {
    setAppliedFamily(family.trim());
    setAppliedGrade(billetGrade.trim());
    setTableFirst(0);
  }

  const note = filtered.length === rows.length
    ? `${rows.length} entries`
    : `${filtered.length} of ${rows.length} entries match search`;

  return (
    <div className="order-table-page">
      <ConfirmDialog />
      {/* {error && <p className="order-table-alert" role="alert">{error}</p>} */}
      <Dialog
        header={draft?.id ? 'Edit recipe' : 'Add recipe'}
        visible={draft != null}
        onHide={() => { if (!saving) setDraft(null); }}
        modal
        draggable={false}
        className="app-dialog order-dialog"
        footer={
          <div>
            <Button type="button" label="Cancel" severity="secondary" outlined disabled={saving} onClick={() => setDraft(null)} />
            <Button type="button" label="Save" loading={saving} onClick={() => { const form = document.getElementById('recipe-form'); if (form instanceof HTMLFormElement) form.requestSubmit(); }} />
          </div>
        }
      >
        <form id="recipe-form" className="dialog-form" onSubmit={submit}>
          {dialogError && <p className="p-error dialog-error" role="alert">{dialogError}</p>}
          <TextField label="Name" required value={draft?.name ?? ''} onChange={value => setDraft(current => current ? { ...current, name: value } : current)} placeholder="Recipe name" />
          <TextField label="Description" value={draft?.description ?? ''} onChange={value => setDraft(current => current ? { ...current, description: value } : current)} placeholder="Optional" />
          <label>
            <span>Family</span>
            <Dropdown
              value={draft?.productFamilyId ?? null}
              options={families}
              optionLabel="name"
              optionValue="id"
              onChange={event => setDraft(current => current ? { ...current, productFamilyId: event.value ?? null } : current)}
              placeholder="Family"
              showClear
              filter={families.length > 6}
              appendTo={document.body}
              className="w-full"
            />
          </label>
          <label>
            <span>Billet type</span>
            <Dropdown
              value={draft?.billetTypeId ?? null}
              options={billetTypes}
              optionLabel="name"
              optionValue="id"
              onChange={event => setDraft(current => current ? { ...current, billetTypeId: event.value ?? null } : current)}
              placeholder="Billet type"
              showClear
              filter={billetTypes.length > 6}
              appendTo={document.body}
              className="w-full"
            />
          </label>
          <TextField label="Billet grade" value={draft?.billetGrade ?? ''} onChange={value => setDraft(current => current ? { ...current, billetGrade: value } : current)} placeholder="Billet grade" />
          <NumberField label="BDM speed" value={draft?.bdmSetupSpeed ?? null} onChange={value => setDraft(current => current ? { ...current, bdmSetupSpeed: value } : current)} placeholder="0" />
          <NumberField label="TM speed" value={draft?.tmSetupSpeed ?? null} onChange={value => setDraft(current => current ? { ...current, tmSetupSpeed: value } : current)} placeholder="0" />
          <label className="recipe-active">
            <input type="checkbox" checked={draft?.isActive ?? true} onChange={event => setDraft(current => current ? { ...current, isActive: event.target.checked } : current)} />
            <span>Active</span>
          </label>
        </form>
      </Dialog>
      <Dialog
        header={detail?.name ?? 'Recipe'}
        visible={detail != null}
        onHide={() => setDetail(null)}
        modal
        draggable={false}
        className="app-dialog order-dialog"
      >
        {detail && (
          <div className="recipe-detail">
            <p>{detail.family || 'No family'} · {detail.billetGrade || 'No billet grade'} · {detail.billetType || 'No billet type'}</p>
            {detail.description && <p>{detail.description}</p>}
            <p>BDM speed {detail.bdmSetupSpeed} · TM speed {detail.tmSetupSpeed} · {detail.isActive ? 'Active' : 'Inactive'}</p>
            <h3>Parameter values</h3>
            {detail.values.length === 0 ? <p className="rolling-orders__empty">No parameter values.</p> : (
              <div className="rolling-orders">
                <div className="rolling-orders__row rolling-orders__head">
                  <span>Parameter</span>
                  <span>Value</span>
                </div>
                {detail.values.map(value => (
                  <div className="rolling-orders__row" key={value.id}>
                    <span>{value.name}</span>
                    <span>{value.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Dialog>

      <div className="order-table-block">
        <div className="panel-header">
          <div className="panel-title">
            <h2>Recipes</h2>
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
          <form className="panel-header__actions" onSubmit={event => { event.preventDefault(); applyFilters(); }}>
            <input
              className="order-header-select"
              aria-label="Family"
              placeholder="Family"
              value={family}
              onChange={event => setFamily(event.target.value)}
            />
            <input
              className="order-header-select"
              aria-label="Billet grade"
              placeholder="Billet grade"
              value={billetGrade}
              onChange={event => setBilletGrade(event.target.value)}
            />
            <Button type="submit" label="Filter" />
            <Button type="button" label="Add" icon="pi pi-plus" onClick={() => { void openNew(); }} />
          </form>
        </div>
        <div className="panel-table-wrap">
          <DataTable
            value={filtered}
            loading={loading || opening}
            className="compact-table master-data-table recipe-table"
            dataKey="id"
            paginator
            first={tableFirst}
            rows={tableRows}
            rowsPerPageOptions={TABLE_ROW_OPTIONS}
            paginatorTemplate={PAGINATOR}
            currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
            onPage={event => { setTableFirst(event.first); setTableRows(event.rows); }}
            onRowClick={event => { void open(event.data as RecipeRow); }}
            scrollable
            scrollHeight="flex"
            showGridlines
            emptyMessage="No records found."
            tableStyle={{ minWidth: '64rem' }}
          >
            <Column header="#" headerClassName="col-index" bodyClassName="col-index" body={(_, options) => tableFirst + (options.rowIndex ?? 0) + 1} />
            <Column field="name" header="Name" />
            <Column field="family" header="Family" />
            <Column field="billetGrade" header="Billet grade" />
            <Column field="billetType" header="Billet type" />
            <Column field="bdmSetupSpeed" header="BDM speed" />
            <Column field="tmSetupSpeed" header="TM speed" />
            {/* <Column field="rollingScheduleCount" header="Rolling schedules" /> */}
            <Column
              header="Actions"
              headerClassName="col-actions"
              bodyClassName="col-actions"
              body={(row: RecipeRow) => (
                <>
                  <button type="button" className="icon-action edit" aria-label={`Edit ${row.name}`} onClick={event => { void openEdit(row, event); }}>
                    <i className="pi pi-pen-to-square" />
                  </button>
                  <button type="button" className="icon-action delete" aria-label={`Delete ${row.name}`} onClick={event => askRemove(row, event)}>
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
