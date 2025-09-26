import { Router } from 'express';
import { body, param, validationResult } from 'express-validator';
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
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// POST materia
router.post(
  '/',
  body('nombre').exists().isString().trim().isLength({ min: 1, max: 120 }),
  asyncHandler(async (req, res) => {
    throwIfInvalid(req);
    const { nombre } = req.body;

    const [[dupe]] = await pool.query('SELECT id FROM materias WHERE nombre = ?', [nombre]);
    if (dupe) {
      const err = new Error('Ya existe una materia con ese nombre');
      err.type = 'conflict';
      throw err;
    }

    const [result] = await pool.query('INSERT INTO materias (nombre) VALUES (?)', [nombre]);
    const id = result.insertId;
    const [[inserted]] = await pool.query('SELECT * FROM materias WHERE id = ?', [id]);
    res.status(201).json(inserted);
  })
);

// GET materias
router.get('/', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM materias ORDER BY id ASC');
  res.json(rows);
}));

// DELETE materia
router.delete('/:id', param('id').isInt({ min: 1 }).toInt(), asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const id = req.params.id;
  const [result] = await pool.query('DELETE FROM materias WHERE id = ?', [id]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'No encontrado' });
  res.status(204).send();
}));

export default router;
