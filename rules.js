export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function fields(body, allowed) {
  check(body && typeof body === 'object' && !Array.isArray(body), 'Ожидается объект JSON');
  check(Object.keys(body).every(key => allowed.includes(key)), 'Лишнее поле или попытка изменить ID');
  return body;
}

export function nameOf(value) {
  check(typeof value === 'string' && value.trim() && [...value.trim()].length <= 100,
    'Укажите название от 1 до 100 символов');
  return value.trim();
}

export function uuid(value) {
  check(typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value),
    'Неверный формат ID');
  return value.toLowerCase();
}

export async function one(db, sql, args, message) {
  const [rows] = await db.execute(sql, args);
  check(rows.length, message, 404);
  return rows[0];
}

// Блокируем рейс до изменения состава. При переносе два рейса
// всегда блокируются в одинаковом порядке, включая обратный перенос.
export async function lockTrips(db, ...ids) {
  const trips = new Map();
  for (const id of [...new Set(ids)].sort()) {
    trips.set(id, await one(db, 'SELECT * FROM trips WHERE id = ? FOR UPDATE', [id], 'Рейс не найден'));
  }
  return trips;
}

// Загрузка вычисляется по фактическому составу. Для пустого рейса получаем нули.
export const tripQuery = `
  SELECT t.*, d.name AS destination_name, f.name AS ferry_name,
         f.vehicle_capacity, f.cargo_capacity,
         CAST(COALESCE(loads.spaces, 0) AS UNSIGNED) AS vehicle_used,
         CAST(COALESCE(loads.cells, 0) AS UNSIGNED) AS cargo_used
  FROM trips t
  JOIN destinations d ON d.id = t.destination_id
  JOIN ferries f ON f.id = t.ferry_id
  LEFT JOIN (
    SELECT trip_id,
      SUM(quantity * CASE vehicle_type WHEN 'car' THEN 1 WHEN 'truck' THEN 2 WHEN 'tractor' THEN 3 ELSE 0 END) AS spaces,
      SUM(CASE WHEN type = 'cargo' THEN quantity ELSE 0 END) AS cells
    FROM passengers GROUP BY trip_id
  ) loads ON loads.trip_id = t.id`;

export function readTrip(db, id) {
  return one(db, tripQuery + ' WHERE t.id = ?', [id], 'Рейс не найден');
}

// Проверяем уже изменённый состав до COMMIT. При ошибке transaction отменит изменение.
export async function checkCapacity(db, id) {
  const trip = await readTrip(db, id);
  check(trip.vehicle_used <= trip.vehicle_capacity, `Недостаточно машиномест. Для всего рейса требуется ${trip.vehicle_used}, на пароме — ${trip.vehicle_capacity}.`, 409);
  check(trip.cargo_used <= trip.cargo_capacity, `Недостаточно грузовых ячеек. Для всего рейса требуется ${trip.cargo_used}, на пароме — ${trip.cargo_capacity}.`, 409);
  return trip;
}
