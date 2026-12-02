import { Tag } from 'primereact/tag';
import type { MmsEquipmentChecklistItem } from '@/types/mmsEquipment.types';
import type { EquipmentTreeDetailLink, EquipmentTreeDetailView } from '@/utils/mms/equipmentTreeUtils';

interface EquipmentTreeDetailProps {
  detail: EquipmentTreeDetailView | null;
  checklists?: MmsEquipmentChecklistItem[];
  checklistsLoading?: boolean;
  onNavigate: (link: EquipmentTreeDetailLink) => void;
}

const LINK_ICONS: Record<EquipmentTreeDetailLink['kind'], string> = {
  project: 'pi-briefcase',
  'facility-type': 'pi-building',
  'project-facility': 'pi-map-marker',
  'equipment-type': 'pi-th-large',
  'project-equipment': 'pi-cog',
  discipline: 'pi-tag',
  'project-subsystem': 'pi-sitemap',
  checklist: 'pi-check-square',
};

export default function EquipmentTreeDetail({
  detail,
  checklists,
  checklistsLoading,
  onNavigate,
}: EquipmentTreeDetailProps) {
  if (!detail) {
    return (
      <div className="empty-state">
        <i className="pi pi-sitemap" />
        <span>Select a node to see linked types and instances.</span>
      </div>
    );
  }

  return (
    <div className="equipment-overview">
      <div className="equipment-overview__selected">
        <span className="equipment-overview__badge">{detail.eyebrow}</span>
        <strong>{detail.title}</strong>
        {detail.rows.length ? (
          <ul className="equipment-overview__chips">
            {detail.rows.map(([label, value]) => (
              <li key={label}>
                <span>{label}</span>
                <em>{value}</em>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {detail.sections.length ? (
        <div
          className={`equipment-overview__board${detail.sections.length === 1 ? ' equipment-overview__board--single' : ''}`}
        >
          {detail.sections.map((section) => (
            <section key={section.title} className="equipment-overview__col">
              <div className="equipment-overview__col-head">
                <span>{section.title}</span>
                <em>{section.links.length}</em>
              </div>

              {section.links.length ? (
                <ul className="equipment-overview__rows">
                  {section.links.map((link) => (
                    <li key={`${link.kind}-${link.id}-${link.extra ?? 'x'}-${link.label}`}>
                      <button type="button" onClick={() => onNavigate(link)}>
                        <i className={`pi ${LINK_ICONS[link.kind] ?? 'pi-angle-right'}`} aria-hidden />
                        <span>
                          <strong>{link.label}</strong>
                          {link.meta ? <small>{link.meta}</small> : null}
                        </span>
                        <i className="pi pi-chevron-right" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="equipment-overview__empty">None linked in master data.</p>
              )}
            </section>
          ))}
        </div>
      ) : null}

      {checklistsLoading ? (
        <div className="equipment-overview__checklists equipment-overview__checklists--loading">
          <i className="pi pi-spin pi-spinner" />
          <span>Loading mapped checklists...</span>
        </div>
      ) : null}

      {!checklistsLoading && checklists ? (
        <section className="equipment-overview__col">
          <div className="equipment-overview__col-head">
            <span>Mapped Checklists</span>
            <em>{checklists.length}</em>
          </div>

          {checklists.length ? (
            <div className="checklist-table-wrap">
              <table className="checklist-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Seq</th>
                    <th>Checklist Name</th>
                    <th>Mandatory</th>
                  </tr>
                </thead>
                <tbody>
                  {checklists.map((item, index) => (
                    <tr key={item.id || `${item.checklistId}-${index}`}>
                      <td>{index + 1}</td>
                      <td>{item.sequenceNo}</td>
                      <td>{item.name}</td>
                      <td>
                        <Tag
                          value={item.isMandatory ? 'Yes' : 'No'}
                          severity={item.isMandatory ? 'warning' : 'info'}
                          rounded
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="equipment-overview__empty">No checklists mapped for this subsystem.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
