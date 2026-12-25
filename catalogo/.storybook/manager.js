import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming';

addons.setConfig({
  theme: create({ base: 'light', brandTitle: 'PayMe · Catálogo de diseño' }),
  // El panel de controles sólo aparece en las historias que los tienen: las
  // que llevan la marca `controles`. En las demás no habría nada que mover.
  layoutCustomisations: {
    showPanel: (estado, porDefecto) => (estado.index?.[estado.storyId]?.tags?.includes('controles') ? porDefecto : false),
  },
});
