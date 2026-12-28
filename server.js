import { app } from './app.js';
import { pool } from './db.js';

const port = Number(process.env.PORT || 3000);
try {
  await pool.query('SELECT id FROM trips LIMIT 1');
  app.listen(port, '127.0.0.1', () => {
    console.log('Сервер запущен. Интерфейс: http://127.0.0.1:' + port + '/');
  }).on('error', error => {
    console.error('Ошибка запуска:', error.code);
    process.exitCode = 1;
    pool.end();
  });
} catch (error) {
  console.error('Проверьте MySQL, схему и .env:', error.code);
  await pool.end();
  process.exitCode = 1;
}

