import type { Messages } from '../../translate';

import { alerts } from './alerts';
import { alerts_app } from './alerts-app';
import { ims_app } from './ims-app';
import { attendance } from './attendance';
import { auth } from './auth';
import { blocks } from './blocks';
import { cameras } from './cameras';
import { calibration } from './calibration';
import { common } from './common';
import { dates } from './dates';
import { factory_admin } from './factory-admin';
import { factory_metrics } from './factory-metrics';
import { nav } from './nav';
import { pages } from './pages';
import { plants } from './plants';
import { results } from './results';
import { links } from './links';
import { maintenance } from './maintenance';
import { sensors } from './sensors';
import { stop_reasons } from './stop-reasons';
import { wifi } from './wifi';
import { support } from './support';

/** Every Gujarati message, by its English text. Loaded on the server only (lib/i18n/server.ts). */
export const GU_NAMESPACES: Record<string, Messages> = {
  common,
  nav,
  dates,
  factory_metrics,
  factory_admin,
  alerts,
  alerts_app,
  ims_app,
  attendance,
  sensors,
  maintenance,
  auth,
  calibration,
  pages,
  results,
  cameras,
  blocks,
  links,
  stop_reasons,
  wifi,
  support,
  plants,
};

export const gu: Messages = Object.assign({}, ...Object.values(GU_NAMESPACES));
