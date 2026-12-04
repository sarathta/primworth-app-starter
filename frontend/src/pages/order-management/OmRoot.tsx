import { Outlet } from 'react-router-dom';
import './orderManagement.scss';

export default function OmRoot() {
  return (
    <div className="order-management-root">
      <Outlet />
    </div>
  );
}
