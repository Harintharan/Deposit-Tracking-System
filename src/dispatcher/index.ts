

import { HttpDispatcher } from './HttpDispatcher';
import type { EventDispatcher } from './EventDispatcher.interface';

export type { EventDispatcher };

export const dispatcher: EventDispatcher = new HttpDispatcher();
