// Sample page, built the way a platform page is built: the platform's page header, card,
// field and table classes, and its SystemField component. Replace freely — keep the classes.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import SystemField from '../../components/system/SystemField';
import { hasPermission } from '../../auth';
import { createItem, getItems } from '../../services/__camel__';
import type { Item, ItemInput } from '../../types/__camel__';

const EMPTY: ItemInput = { code: '', name: '', description: '', is_active: true };

export default function ItemsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<ItemInput>(EMPTY);
  const canCreate = hasPermission('__PERM__C');

  const load = useCallback(async () => {
    const res = await getItems();
    if (res.success && res.data) { setItems(res.data); setMessage(''); }
    else { setItems([]); setMessage(res.message); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const res = await createItem(draft);
    setMessage(res.message);
    if (res.success) { setDraft(EMPTY); setShowForm(false); await load(); }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>__Name__</h2>
          <p className="page-sub">Items of the current project.</p>
        </div>
        <div className="page-header__actions">
          {canCreate && (
            <button type="button" className="btn btn--primary" onClick={() => setShowForm(v => !v)}>
              <span className="material-symbols-outlined">add</span>
              Add Item
            </button>
          )}
        </div>
      </div>

      {message && <p className="page-sub" role="status">{message}</p>}

      {showForm && canCreate && (
        <div className="card">
          <div className="card__header"><h3>New item</h3></div>
          <div className="card__body">
            <form onSubmit={submit} className="form-grid">
              <SystemField label="Code *">
                <input value={draft.code} onChange={e => setDraft({ ...draft, code: e.target.value })} required maxLength={50} placeholder=" " />
              </SystemField>
              <SystemField label="Name *">
                <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} required maxLength={150} placeholder=" " />
              </SystemField>
              <div className="form-footer">
                <button type="button" className="btn--stroked" onClick={() => { setShowForm(false); setDraft(EMPTY); }}>Cancel</button>
                <button type="submit" className="btn btn--primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="table-scroll">
        <table className="system-table">
          <thead><tr><th>Code</th><th>Name</th><th>Active</th></tr></thead>
          <tbody>
            {items.map(i => <tr key={i.item_id}><td>{i.code}</td><td>{i.name}</td><td>{i.is_active ? 'Yes' : 'No'}</td></tr>)}
            {items.length === 0 && <tr><td colSpan={3}>No items yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
