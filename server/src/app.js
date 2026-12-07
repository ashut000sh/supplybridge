import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { authenticate, requireOrg } from './middleware/auth.js';
import { errorHandler } from './utils/errors.js';
import authRoutes from './routes/auth.js';
import organizationRoutes from './routes/organization.js';
import supplierRoutes from './routes/suppliers.js';
import catalogRoutes from './routes/catalog.js';
import requestRoutes from './routes/requests.js';
import quotationRoutes from './routes/quotations.js';
import orderRoutes from './routes/orders.js';
import reportRoutes from './routes/reports.js';
import notificationRoutes from './routes/notifications.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.clientOrigin.split(','), credentials: false }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'supplybridge-api' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/admin', authenticate, adminRoutes);

  // Everything below acts on behalf of one organisation (tenant).
  const tenant = [authenticate, requireOrg];
  app.use('/api/organization', ...tenant, organizationRoutes);
  app.use('/api/suppliers', ...tenant, supplierRoutes);
  app.use('/api/catalog', ...tenant, catalogRoutes);
  app.use('/api/requests', ...tenant, requestRoutes);
  app.use('/api/quotations', ...tenant, quotationRoutes);
  app.use('/api/orders', ...tenant, orderRoutes);
  app.use('/api/reports', ...tenant, reportRoutes);
  app.use('/api/notifications', ...tenant, notificationRoutes);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));

  // In production the built React app is served by the API server.
  const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
