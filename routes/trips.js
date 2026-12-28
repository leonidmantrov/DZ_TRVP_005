import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { pool, transaction } from '../db.js';
import { check, fields, uuid, lockTrips, tripQuery, readTrip, checkCapacity } from '../rules.js';

const router = Router();
router.get('/', async (req, res) => {
  const [rows] = await pool.query(tripQuery + ' ORDER BY destination_name, ferry_name, t.id');
  res.json(rows);
});
router.get('/:id', async (req, res) => {
  res.json(await readTrip(pool, uuid(req.params.id)));
});

async function save(req, res) {
  const { destination_id, ferry_id } = fields(req.body, ['destination_id', 'ferry_id', 'confirm_destination_from']);
  check([destination_id, ferry_id].every(n => Number.isSafeInteger(n) && n > 0),
    'Выберите пункт назначения и паром');
  const create = req.method === 'POST';
  const id = create ? randomUUID() : uuid(req.params.id);
  const trip = await transaction(async db => {
    if (!create) {
      const current = (await lockTrips(db,id)).get(id);
      if (current.destination_id !== destination_id) {
        const [cards] = await db.execute('SELECT id FROM passengers WHERE trip_id=? LIMIT 1',[id]);
        check(!cards.length || req.body.confirm_destination_from === current.destination_id,
          'В рейсе есть автомобили или грузы. Подтвердите смену направления для всего рейса.',409);
      }
    }
    // Внешние ключи проверяют наличие обоих справочных значений.
    await db.execute(create
      ? 'INSERT INTO trips (destination_id, ferry_id, id) VALUES (?, ?, ?)'
      : 'UPDATE trips SET destination_id = ?, ferry_id = ? WHERE id = ?',
      [destination_id, ferry_id, id]);
    return checkCapacity(db, id);
  });
  res.status(create ? 201 : 200).json(trip);
}
router.post('/', save);
router.put('/:id', save);
router.delete('/:id', async (req, res) => {
  // Связанные записи удаляются по ON DELETE CASCADE в MySQL.
  const [result] = await pool.execute('DELETE FROM trips WHERE id = ?', [uuid(req.params.id)]);
  check(result.affectedRows, 'Рейс не найден', 404);
  res.sendStatus(204);
});
export default router;
