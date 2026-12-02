// The module's root. The platform Shell already provides the header, sidebar and project
// selector; this only renders whichever child route is active. Nothing here fetches data or
// reads the project — child pages call the service, and the service sends the project header.

import { Outlet } from 'react-router-dom';

export default function RmpRoot() {
  return <Outlet />;
}
