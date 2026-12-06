import { agg } from '../engine/analytics.js';
self.onmessage = e => self.postMessage({ id: e.data.id, r: agg(e.data.rows, e.data.s) });
