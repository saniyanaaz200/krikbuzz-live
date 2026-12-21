import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { q } from './db.js';

const sign = u => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
const publicUser = u => ({ id: u.id, email: u.email, name: u.name, role: u.role });

export function auth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'login required' }); }
}
export const admin = (req, res, next) =>
  req.user.role === 'admin' ? next() : res.status(403).json({ error: 'admin only' });

export const authRoutes = Router();

authRoutes.post('/signup', async (req, res) => {
  const { email, password, name } = req.body ?? {};
  if (typeof email !== 'string' || !email.includes('@') ||
      typeof password !== 'string' || password.length < 8 ||
      typeof name !== 'string' || !name.trim())
    return res.status(400).json({ error: 'valid email, name and 8+ character password required' });
  const [user] = await q(
    `insert into users (email, name, password_hash) values ($1, $2, $3)
     on conflict (email) do nothing returning *`,
    [email.toLowerCase(), name.trim(), await bcrypt.hash(password, 10)]);
  if (!user) return res.status(409).json({ error: 'email already registered' });
  res.status(201).json({ token: sign(user), user: publicUser(user) });
});

authRoutes.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  const [user] = await q('select * from users where email=$1', [String(email).toLowerCase()]);
  if (!user || !(await bcrypt.compare(String(password), user.password_hash)))
    return res.status(401).json({ error: 'wrong email or password' });
  res.json({ token: sign(user), user: publicUser(user) });
});

export async function ensureAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  await q(
    `insert into users (email, name, password_hash, role) values ($1, 'Admin', $2, 'admin')
     on conflict (email) do nothing`,
    [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)]);
}