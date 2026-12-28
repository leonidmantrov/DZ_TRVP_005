import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {pool} from '../db.js';

export async function isolate(t) {
  const prefix = 'test_' + randomBytes(8).toString('hex') + '_';
  const sql = text => text.replace(/\b(destinations|ferries|trips|passengers|shipment_units|valid_vehicle_type)\b/g, prefix + '$1');
  const query = pool.query.bind(pool);
  const connect = pool.getConnection.bind(pool);
  t.after(async () => {
    try {
      for (const table of ['shipment_units','passengers','trips','ferries','destinations']) {
        await query('DROP TABLE IF EXISTS ' + prefix + table);
      }
    } finally { await pool.end(); }
  });

  const db = await connect();
  try {
    for (const file of ['01_schema.sql','02_seed.sql']) {
      const script = await readFile(new URL('../sql/' + file, import.meta.url), 'utf8');
      for (const statement of script.split(';')) {
        if (statement.trim()) await db.query(sql(statement));
      }
    }
  } finally { db.release(); }

  function redirect(client) {
    for (const method of ['query','execute']) {
      const run = client[method].bind(client);
      client[method] = (text,...args) => run(sql(text),...args);
    }
    return client;
  }
  redirect(pool);
  pool.getConnection = async () => redirect(await connect());
}

