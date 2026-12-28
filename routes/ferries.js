import { Router } from 'express';
import { pool } from '../db.js';

import { check, fields, nameOf } from '../rules.js';
const router = Router();

router.post('/', async (req, res) => {
  const {name, vehicle_capacity, cargo_capacity} = fields(req.body,
    ['name','vehicle_capacity','cargo_capacity']);
  const title = nameOf(name);
  check([vehicle_capacity, cargo_capacity].every(n => Number.isInteger(n) && n >= 0 && n <= 2147483647),
    'Вместимость должна быть целым неотрицательным числом');
  check(vehicle_capacity || cargo_capacity, 'Укажите хотя бы одно машиноместо или грузовую ячейку');
  const [result] = await pool.execute(
    'INSERT INTO ferries (name, vehicle_capacity, cargo_capacity) VALUES (?, ?, ?)',
    [title, vehicle_capacity, cargo_capacity]);
  res.status(201).json({id:result.insertId, name:title, vehicle_capacity, cargo_capacity});
});

router.get('/', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM ferries ORDER BY name');
  res.json(rows);
});
export default router;
