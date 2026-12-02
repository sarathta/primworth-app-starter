import { Outlet } from 'react-router-dom';

// MMS pages are mounted as their own routes. This root exists so the manifest names a page file.
export default function MmsRoot() {
  return <Outlet />;
}
