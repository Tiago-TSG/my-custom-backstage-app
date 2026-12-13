import {
  createFrontendPlugin,
  PageBlueprint,
} from '@backstage/frontend-plugin-api';
import DashboardIcon from '@material-ui/icons/Dashboard';

import { rootRouteRef } from './routes';

export const page = PageBlueprint.make({
  params: {
    path: '/status-ambientes',
    routeRef: rootRouteRef,
    loader: () =>
      import('./components/StatusPage').then(m => <m.StatusPage />),
  },
});

export const statusAmbientesPlugin = createFrontendPlugin({
  pluginId: 'status-ambientes',
  title: 'Status Ambientes',
  icon: <DashboardIcon />,
  extensions: [page],
  routes: {
    root: rootRouteRef,
  },
});
