import { Router } from 'express';
import { pool } from '../db.js';
import { fields, nameOf } from '../rules.js';

const router = Router();
router.get('/', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM destinations ORDER BY name');
  res.json(rows);
});
router.post('/', async (req, res) => {
  const name = nameOf(fields(req.body, ['name']).name);
  const [result] = await pool.execute('INSERT INTO destinations (name) VALUES (?)', [name]);
  res.status(201).json({ id: result.insertId, name });
});
export default router;
