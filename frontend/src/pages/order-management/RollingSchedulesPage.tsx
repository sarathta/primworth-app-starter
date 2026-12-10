import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import {
  getRollingSchedules,
  rebuildRollingSchedules,
  type RollingOrderLine,
  type RollingSchedule,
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

  return (
    <div className="order-table-page">
      {/* {error && <p className="order-table-alert" role="alert">{error}</p>} */}
      {notice && <p className="order-table-intro">{notice}</p>}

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
            <Column field="recipeName" header="Recipe" />
            <Column field="tonnage" header="Tonnage" />
            <Column field="plannedBilletCount" header="Planned billets" />
            <Column field="noOfPo" header="Number of POs" />
            <Column header="Start" body={(row: RollingSchedule) => when(row.startTime)} />
            <Column header="End" body={(row: RollingSchedule) => when(row.endTime)} />
          </DataTable>
        </div>
        <p className="table-note">{note}</p>
      </div>
    </div>
  );
}
