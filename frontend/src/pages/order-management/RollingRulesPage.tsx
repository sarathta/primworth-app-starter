import { useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { DecisionGraph, JdmConfigProvider, type DecisionGraphType } from '@gorules/jdm-editor';
import '@gorules/jdm-editor/dist/style.css';
import { getRollingRule, saveRollingRule } from '../../services/orderManagement';

const EMPTY: DecisionGraphType = { nodes: [], edges: [] };

export default function RollingRulesPage() {
  const [graph, setGraph] = useState<DecisionGraphType>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getRollingRule()
      .then(rule => { if (active) setGraph(rule.content as DecisionGraphType); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Could not load the rolling schedule rule.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await saveRollingRule(graph);
      setGraph(saved.content as DecisionGraphType);
      setNotice('Rule saved. New rolling schedules use this decision.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the rule.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="order-table-page rule-editor-page">
      {/* {error && <p className="order-table-alert" role="alert">{error}</p>} */}
      {notice && <p className="order-table-intro">{notice}</p>}
      <div className="order-table-block">
        <div className="panel-header">
          <div className="panel-title">
            <h2>Rolling schedule rules</h2>
          </div>
          <div className="panel-header__actions">
            <Button type="button" label="Save" icon="pi pi-save" size="small" severity="secondary" loading={saving || loading} onClick={() => { void save(); }} />
          </div>
        </div>
        <div className="rule-editor-canvas">
          {!loading && (
            <JdmConfigProvider>
              <DecisionGraph value={graph} onChange={setGraph} />
            </JdmConfigProvider>
          )}
        </div>
      </div>
    </div>
  );
}
