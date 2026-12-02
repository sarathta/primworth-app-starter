// Worked example page, built the way a platform page is built: the platform's page header,
// card, field and table classes, and its SystemField component. Nothing here is styled by
// hand, so it looks the same here and after integration.

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import SystemField from '../../components/system/SystemField';
import { hasPermission } from '../../auth';
import { createRawMaterial, getRawMaterials } from '../../services/rawMaterialPlanner';
import type { RawMaterial, RawMaterialInput } from '../../types/rawMaterialPlanner';

const EMPTY: RawMaterialInput = { code: '', name: '', category_id: 0, unit_id: 0, description: '', is_active: true };

export default function RawMaterialsPage() {
  const [items, setItems] = useState<RawMaterial[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<RawMaterialInput>(EMPTY);
  const canCreate = hasPermission('RMPC');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await getRawMaterials();
    setLoading(false);
    if (res.success && res.data) {
      setItems(res.data);
      setMessage('');
    } else {
      setItems([]);
      setMessage(res.message); // e.g. "Raw Material Planner is not enabled for this project."
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const res = await createRawMaterial(draft);
    setMessage(res.message);
    if (res.success) {
      setDraft(EMPTY);
      setShowForm(false);
      await load();
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Raw Materials</h2>
          <p className="page-sub">Charge materials available to this plant, with their category and unit.</p>
        </div>
        <div className="page-header__actions">
          {canCreate && (
            <button type="button" className="btn btn--primary" onClick={() => setShowForm(v => !v)}>
              <span className="material-symbols-outlined">add</span>
              Add Raw Material
            </button>
          )}
        </div>
      </div>

      {message && <p className="page-sub" role="status">{message}</p>}

      {showForm && canCreate && (
        <div className="card">
          <div className="card__header"><h3>New raw material</h3></div>
          <div className="card__body">
            <form onSubmit={submit} className="form-grid">
              <SystemField label="Code *">
                <input value={draft.code} onChange={e => setDraft({ ...draft, code: e.target.value })} required maxLength={50} placeholder=" " />
              </SystemField>
              <SystemField label="Name *">
                <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} required maxLength={150} placeholder=" " />
              </SystemField>
              <SystemField label="Category id *">
                <input type="number" min={1} value={draft.category_id || ''} onChange={e => setDraft({ ...draft, category_id: Number(e.target.value) })} required placeholder=" " />
              </SystemField>
              <SystemField label="Unit id *">
                <input type="number" min={1} value={draft.unit_id || ''} onChange={e => setDraft({ ...draft, unit_id: Number(e.target.value) })} required placeholder=" " />
              </SystemField>
              <div className="form-footer">
                <button type="button" className="btn--stroked" onClick={() => { setShowForm(false); setDraft(EMPTY); }}>Cancel</button>
                <button type="submit" className="btn btn--primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {loading ? (
        <p className="page-sub">Loading…</p>
      ) : (
        <div className="table-scroll">
          <table className="system-table">
            <thead>
              <tr><th>Code</th><th>Name</th><th>Category</th><th>Unit</th><th>Active</th></tr>
            </thead>
            <tbody>
              {items.map(m => (
                <tr key={m.raw_material_id}>
                  <td>{m.code}</td>
                  <td>{m.name}</td>
                  <td>{m.category_name}</td>
                  <td>{m.unit_symbol}</td>
                  <td>{m.is_active ? 'Yes' : 'No'}</td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={5}>No raw materials yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
