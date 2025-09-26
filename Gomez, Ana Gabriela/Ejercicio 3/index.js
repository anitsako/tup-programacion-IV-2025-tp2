import 'dotenv/config';
import express from 'express';
import { testConnection, pool } from './db.js';
import alumnoRouter from './alumno.js';
import materiaRouter from './materia.js';

const app = express();
app.use(express.json());

// Health
app.get('/health', (_req, res) => res.json({ ok: true }));
app.get('/health/db', async (_req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Rutas
app.use('/materias', materiaRouter);
app.use('/alumnos', alumnoRouter);

// 404
app.use((req, res) => res.status(404).json({ error: 'Recurso no encontrado' }));

// Handler de errores
app.use((err, _req, res, _next) => {
  console.error('[ERR]', err);
  if (err.type === 'validation') return res.status(400).json({ errors: err.errors });
  if (err.type === 'conflict') return res.status(409).json({ error: err.message });
  res.status(500).json({ error: 'Error interno' });
});

const PORT = process.env.PORT || 3003;

testConnection()
  .then(() => app.listen(PORT, () => console.log(`Servidor OK en http://localhost:${PORT}`)))
  .catch(err => {
    console.error('❌ Error al conectar DB:', err);
    process.exit(1);
  });
