import { resize } from '../units.js';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { pool, transaction } from '../db.js';
import { fields, check, uuid, one, nameOf, lockTrips, checkCapacity } from '../rules.js';

const router = Router();
router.get('/', async (req, res) => {
  const filter = req.query.trip_id;
  const [rows] = await pool.execute('SELECT * FROM passengers' +
    (filter === undefined ? '' : ' WHERE trip_id = ?') + ' ORDER BY name, id',
    filter === undefined ? [] : [uuid(filter)]);
  res.json(rows);
});

function passenger(db, id, lock = false) {
  return one(db, 'SELECT * FROM passengers WHERE id = ?' + (lock ? ' FOR UPDATE' : ''),
    [id], 'Груз или автомобиль не найден');
}
router.get('/:id', async (req, res) => {
  res.json(await passenger(pool, uuid(req.params.id)));
});

router.get('/:id/units', async (req,res) => {
  const id = uuid(req.params.id);
  await passenger(pool,id);
  const [rows] = await pool.execute('SELECT id FROM shipment_units WHERE passenger_id=? ORDER BY seq',[id]);
  res.json(rows.map(row=>row.id));
});

// Проверяем именно ту версию карточки, которую видел оператор.
function verify(row, source, revision) {
  check(row.trip_id === source && row.revision === revision,
    'Карточка изменилась в другой вкладке. Обновите страницу и повторите действие.',409);
}

router.patch('/:id/move', async (req,res)=>{
  const id = uuid(req.params.id);
  const data = fields(req.body,['source_id','trip_id','quantity','revision']);
  const source = uuid(data.source_id), target = uuid(data.trip_id);
  const n = data.quantity;
  check(source !== target,'Выберите другой рейс');
  check(Number.isSafeInteger(n) && n > 0,'Укажите целое положительное количество');
  const moved = await transaction(async db=>{
    const trips = await lockTrips(db,source,target);
    const card = await passenger(db,id,true);
    verify(card,source,data.revision);
    check(trips.get(source).destination_id === trips.get(target).destination_id,
      'Перенос невозможен. Пункты назначения не совпадают',409);
    check(n <= card.quantity,'Количество превышает остаток в карточке',409);
    let movedId = id;
    if (n === card.quantity) {
      await db.execute('UPDATE passengers SET trip_id=?, revision=revision+1 WHERE id=?',[target,id]);
    } else {
      movedId = randomUUID();
      await db.execute('UPDATE passengers SET quantity=quantity-?, revision=revision+1 WHERE id=?',[n,id]);
      await db.execute('INSERT INTO passengers (id,trip_id,name,type,vehicle_type,quantity) VALUES (?,?,?,?,?,?)',
        [movedId,target,card.name,card.type,card.vehicle_type,n]);
      const [result] = await db.query('UPDATE shipment_units SET passenger_id=? WHERE passenger_id=? ORDER BY seq DESC LIMIT ?',[movedId,id,n]);
      check(result.affectedRows === n,'Состав карточки изменился',409);
    }
    await checkCapacity(db,target);
    return passenger(db,movedId);
  });
  res.json(moved);
});

async function save(req, res) {
  const create = req.method === 'POST';
  const id = create ? randomUUID() : uuid(req.params.id);
  const { name, type, vehicle_type = null, quantity, trip_id, revision } =
    fields(req.body, ['name', 'type', 'vehicle_type', 'quantity', 'trip_id', ...(create ? [] : ['revision'])]);
  const target = uuid(trip_id);
  check((type === 'cargo' && vehicle_type === null) ||
    (type === 'vehicle' && ['car', 'truck', 'tractor'].includes(vehicle_type)),
    'Для автомобиля укажите его тип, для груза оставьте тип автомобиля пустым');
  if (quantity !== undefined) {
    check(Number.isInteger(quantity) && quantity > 0 && quantity <= 2147483647,
      'Количество должно быть целым числом от 1 до 2147483647');
  }
  const values = [nameOf(name), type, vehicle_type, quantity ?? (create ? 1 : null), target, id];
  const result = await transaction(async db => {
    await lockTrips(db, target);
    let previous = 0;
    if (!create) {
      const current = await passenger(db, id, true);
      verify(current,target,revision);
      previous = current.quantity;
    }
    await db.execute(create
      ? 'INSERT INTO passengers (name, type, vehicle_type, quantity, trip_id, id) VALUES (?, ?, ?, ?, ?, ?)'
      : 'UPDATE passengers SET revision=revision+1, name = ?, type = ?, vehicle_type = ?, quantity = COALESCE(?, quantity), trip_id = ? WHERE id = ?',
      values);
    await checkCapacity(db, target);
    await resize(db,id,(quantity ?? (create ? 1 : previous))-previous);
    return passenger(db, id);
  });
  res.status(create ? 201 : 200).json(result);
}
router.post('/', save);
router.put('/:id', save);
router.delete('/:id', async (req, res) => {
  const id = uuid(req.params.id);
  const source = uuid(req.query.source_id);
  const revision = Number(req.query.revision);
  check(Number.isSafeInteger(revision) && revision > 0, 'Укажите версию карточки');
  await transaction(async db => {
    await lockTrips(db, source);
    verify(await passenger(db, id, true), source, revision);
    await db.execute('DELETE FROM passengers WHERE id = ?', [id]);
  });
  res.sendStatus(204);
});
export default router;
