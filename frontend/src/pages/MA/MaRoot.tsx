import { Outlet } from 'react-router-dom';

// MA pages are mounted as their own routes. This root exists so the manifest names a page file.
export default function MaRoot() {
  return <Outlet />;
}
