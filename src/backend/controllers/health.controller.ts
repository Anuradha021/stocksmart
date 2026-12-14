import type { RequestHandler } from 'express';
import { isDatabaseReachable } from '../config/database';

export const getHealth: RequestHandler = async (_req, res) => {
  const isDatabaseUp = await isDatabaseReachable();

  res.status(isDatabaseUp ? 200 : 503).json({
    status: isDatabaseUp ? 'ok' : 'degraded',
    database: isDatabaseUp ? 'up' : 'down',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
};
