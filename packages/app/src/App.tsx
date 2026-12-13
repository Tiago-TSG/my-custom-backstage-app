import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import statusAmbientesPlugin from '@internal/backstage-plugin-status-ambientes';
import { navModule } from './modules/nav';
import { homeModule } from './modules/home';

export default createApp({
  features: [
    catalogPlugin,
    statusAmbientesPlugin,
    navModule,
    homeModule,
  ],
});
