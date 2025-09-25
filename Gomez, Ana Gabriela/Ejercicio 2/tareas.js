import { Router } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { pool } from './db.js';

const router = Router();

function throwIfInvalid(req) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const err = new Error('Validation error');
    err.type = 'validation';
    err.errors = errors.array();
    throw err;
  }
}
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const toBool = (v) => {
  if (typeof v === 'boolean') return v;
  if (v === '1' || v === 1 || String(v).toLowerCase() === 'true') return true;
  if (v === '0' || v === 0 || String(v).toLowerCase() === 'false') return false;
  return undefined;
};

// Validadores
const idParam = [ param('id').isInt({ min: 1 }).toInt() ];

const createValidator = [
  body('nombre')
    .exists().withMessage('nombre requerido')
    .isString().trim().isLength({ min: 1, max: 120 }),
  body('completada')
    .optional()
    .isBoolean().withMessage('completada debe ser boolean')
    .toBoolean()
];

const updateValidator = [
  idParam[0],
  body('nombre').optional().isString().trim().isLength({ min: 1, max: 120 }),
  body('completada').optional().isBoolean().toBoolean()
];

const listQueryValidator = [
  query('completada').optional().isBoolean().toBoolean(),
  query('estado').optional().isIn(['completed','pending']),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('offset').optional().isInt({ min: 0 }).toInt(),
  query('sortBy').optional().isIn(['id','nombre','completada','created_at','updated_at']),
  query('order').optional().isIn(['asc','desc']).toLowerCase()
];

// Endpoints

// POST /tareas  (nombre único)
router.post('/', createValidator, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const { nombre } = req.body;
  const completada = req.body.completada ?? false;

  const [[dupe]] = await pool.query('SELECT id FROM tareas WHERE nombre = ?', [nombre]);
  if (dupe) {
    const err = new Error('Ya existe una tarea con ese nombre');
    err.type = 'conflict';
    throw err;
  }

  const [result] = await pool.query(
    'INSERT INTO tareas (nombre, completada) VALUES (?, ?)',
    [nombre, completada ? 1 : 0]
  );
  const id = result.insertId;
  const [[inserted]] = await pool.query('SELECT * FROM tareas WHERE id = ?', [id]);
  inserted.completada = !!inserted.completada;
  res.status(201).json(inserted);
}));

// GET /tareas
router.get('/', listQueryValidator, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  let { completada, estado, limit = 50, offset = 0, sortBy = 'id', order = 'asc' } = req.query;

  if (estado === 'completed') completada = true;
  if (estado === 'pending') completada = false;

  let sql = 'SELECT * FROM tareas';
  const params = [];
  const wh = [];

  if (completada !== undefined) {
    const b = toBool(completada);
    if (b === undefined) {
      const err = new Error('Valor inválido para completada');
      err.type = 'validation';
      throw err;
    }
    wh.push('completada = ?');
    params.push(b ? 1 : 0);
  }

  if (wh.length) sql += ' WHERE ' + wh.join(' AND ');
  sql += ` ORDER BY ${sortBy} ${order.toUpperCase()} LIMIT ? OFFSET ?`;
  params.push(Number(limit), Number(offset));

  const [rows] = await pool.query(sql, params);
  rows.forEach(r => r.completada = !!r.completada);

  res.json({ items: rows, pagination: { limit: Number(limit), offset: Number(offset) } });
}));

// GET /tareas/:id
router.get('/:id', idParam, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const id = req.params.id;
  const [[row]] = await pool.query('SELECT * FROM tareas WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: 'No encontrado' });
  row.completada = !!row.completada;
  res.json(row);
}));

// PUT /tareas/:id
router.put('/:id', updateValidator, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const id = req.params.id;

  const [[existe]] = await pool.query('SELECT * FROM tareas WHERE id = ?', [id]);
  if (!existe) return res.status(404).json({ error: 'No encontrado' });

  let nombre = req.body.nombre ?? existe.nombre;
  let completada = (req.body.completada !== undefined) ? req.body.completada : !!existe.completada;

  if (req.body.nombre && req.body.nombre !== existe.nombre) {
    const [[dupe]] = await pool.query('SELECT id FROM tareas WHERE nombre = ? AND id <> ?', [req.body.nombre, id]);
    if (dupe) {
      const err = new Error('Ya existe una tarea con ese nombre');
      err.type = 'conflict';
      throw err;
    }
  }

  await pool.query(
    'UPDATE tareas SET nombre = ?, completada = ? WHERE id = ?',
    [nombre, completada ? 1 : 0, id]
  );

  const [[updated]] = await pool.query('SELECT * FROM tareas WHERE id = ?', [id]);
  updated.completada = !!updated.completada;
  res.json(updated);
}));

// DELETE /tareas/:id
router.delete('/:id', idParam, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const id = req.params.id;
  const [result] = await pool.query('DELETE FROM tareas WHERE id = ?', [id]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'No encontrado' });
  res.status(204).send();
}));

export default router;
