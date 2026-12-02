import { useSearchParams } from 'react-router-dom';
import PMChecklist from '../PMChecklist/PMChecklist';
import PMExecution from '../PMExecution/PMExecution';
import '../PMSchedule/PMSchedule.scss';
import './PMWork.scss';

type PmWorkTab = 'execution' | 'checklist';

export default function PMWork() {
  const [searchParams, setSearchParams] = useSearchParams();
  const screenTab: PmWorkTab = searchParams.get('tab') === 'checklist' ? 'checklist' : 'execution';

  const setScreenTab = (tab: PmWorkTab) => {
    setSearchParams(tab === 'checklist' ? { tab: 'checklist' } : {}, { replace: true });
  };

  return (
    <div className="pm-schedule-root pm-work-root">
      <section className="master-screen">
        <div className="page-shell">
          <header className="page-header">
            <div className="page-header__icon">
              <i className="pi pi-play" />
            </div>
            <div className="page-header__text">
              <h1>PM Execution</h1>
              <p>View schedules assigned to you and complete in-progress checklists.</p>
            </div>
          </header>

          <section className="pm-workspace">
            <header className="pm-workspace__header">
              <nav className="pm-screen-tabs" role="tablist" aria-label="PM execution views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={screenTab === 'execution'}
                  className={`pm-screen-tab${screenTab === 'execution' ? ' pm-screen-tab--active' : ''}`}
                  onClick={() => setScreenTab('execution')}
                >
                  <i className="pi pi-list" />
                  Assigned Schedules
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={screenTab === 'checklist'}
                  className={`pm-screen-tab${screenTab === 'checklist' ? ' pm-screen-tab--active' : ''}`}
                  onClick={() => setScreenTab('checklist')}
                >
                  <i className="pi pi-check-square" />
                  Checklist
                </button>
              </nav>
            </header>

            <section className="pm-workspace__body">
              {screenTab === 'execution' ? <PMExecution embedded /> : <PMChecklist embedded />}
            </section>
          </section>
        </div>
      </section>
    </div>
  );
}
