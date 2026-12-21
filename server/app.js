import { chatRoutes } from './chat.js';
import { authRoutes } from './auth.js';
import { matchRoutes } from './match.js';
import { predictionRoutes } from './predictions.js';
import { askRoutes } from './ask.js';
import { summaryRoutes } from './summary.js';
import express from 'express';
import path from 'node:path';

export const app = express();
app.use(express.json({ limit: '10kb' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/matches', predictionRoutes);
app.use('/api/matches', chatRoutes);
app.use('/api/matches', askRoutes);
app.use('/api/matches', summaryRoutes);
const dist = path.resolve('web/dist');
app.use(express.static(dist));
app.use((req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'not found' });
  res.sendFile(path.join(dist, 'index.html'));
});