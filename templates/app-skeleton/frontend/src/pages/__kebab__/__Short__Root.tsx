// __Name__ — module root. The platform Shell already supplies header, sidebar and project
// selector; this only renders whichever child route is active.
import { Outlet } from 'react-router-dom';

export default function __Short__Root() {
  return <Outlet />;
}
