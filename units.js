// Новые единицы получают UUID. При уменьшении количества убираем последние.
import { randomUUID } from 'node:crypto';

export async function resize(db, id, delta) {
  if (delta < 0) {
    await db.query('DELETE FROM shipment_units WHERE passenger_id=? ORDER BY seq DESC LIMIT ?', [id,-delta]);
  }
  while (delta > 0) {
    const count = Math.min(delta, 500);
    const values = Array.from({length:count}, () => [randomUUID(),id]);
    await db.query('INSERT INTO shipment_units (id, passenger_id) VALUES ?', [values]);
    delta -= count;
  }
}
