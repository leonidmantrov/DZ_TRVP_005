import { fileURLToPath } from 'node:url';
import express from 'express';
import destinations from './routes/destinations.js';
import ferries from './routes/ferries.js';
import trips from './routes/trips.js';
import passengers from './routes/passengers.js';

export const app = express();
app.disable('x-powered-by');

app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))));
app.use(express.json({ limit: '16kb' }));
app.use('/api/destinations', destinations);
app.use('/api/ferries', ferries);
app.use('/api/trips', trips);
app.use('/api/passengers', passengers);
app.use((req, res) => res.status(404).json({ error: 'Адрес не найден' }));

app.use((err, req, res, next) => {
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Такая запись уже существует' });
  if (err.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'Проверьте пункт назначения и паром' });
  if (err.type) return res.status(err.status || 400).json({ error: 'Проверьте формат и размер JSON' });
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err.code || err.name);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

