import {pool,transaction} from './db.js';
import {resize} from './units.js';
import {readFile} from 'node:fs/promises';
try {
  if (!(await pool.query("SHOW COLUMNS FROM passengers LIKE 'revision'"))[0].length)
    await pool.query('ALTER TABLE passengers ADD COLUMN revision INT UNSIGNED NOT NULL DEFAULT 1');
  const sql = await readFile(new URL('./sql/05_units.sql',import.meta.url),'utf8');
  await pool.query(sql.replace('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS '));
  await transaction(async db=>{
    const [cards]=await db.query('SELECT id,quantity FROM passengers FOR UPDATE');
    for (const card of cards) {
      const [[{n}]]=await db.execute('SELECT COUNT(*) n FROM shipment_units WHERE passenger_id=?',[card.id]);
      if (n>card.quantity) throw Error('Проверьте состав карточки');
      await resize(db,card.id,card.quantity-n);
    }
    console.log(cards.length, (await db.query('SELECT COUNT(DISTINCT id) n FROM shipment_units'))[0]);
  });
} finally {await pool.end()}
