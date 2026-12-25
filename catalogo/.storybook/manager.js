import { addons } from 'storybook/manager-api';

// Una galería de referencia sin panel de controles vacío sobre la pieza.
addons.setConfig({ layoutCustomisations: { showPanel: () => false } });
