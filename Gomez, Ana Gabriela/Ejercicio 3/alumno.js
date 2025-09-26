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

// POST alumno
router.post(
  '/',
  [
    body('nombre').exists().isString().trim().isLength({ min: 1, max: 120 }),
    body('materia_id').isInt({ min: 1 }).toInt(),
    body('nota1').isFloat({ min: 0, max: 10 }).toFloat(),
    body('nota2').isFloat({ min: 0, max: 10 }).toFloat(),
    body('nota3').isFloat({ min: 0, max: 10 }).toFloat()
  ],
  asyncHandler(async (req, res) => {
    throwIfInvalid(req);
    const { nombre, materia_id, nota1, nota2, nota3 } = req.body;

    // Verificar materia existe
    const [[materia]] = await pool.query('SELECT * FROM materias WHERE id = ?', [materia_id]);
    if (!materia) return res.status(400).json({ error: 'Materia no encontrada' });

    // Verificar duplicado (nombre + materia)
    const [[dupe]] = await pool.query(
      'SELECT id FROM alumnos WHERE nombre = ? AND materia_id = ?',
      [nombre, materia_id]
    );
    if (dupe) {
      const err = new Error('Ya existe ese alumno en esa materia');
      err.type = 'conflict';
      throw err;
    }

    const [result] = await pool.query(
      'INSERT INTO alumnos (nombre, materia_id, nota1, nota2, nota3) VALUES (?, ?, ?, ?, ?)',
      [nombre, materia_id, nota1, nota2, nota3]
    );
    const id = result.insertId;
    const [[inserted]] = await pool.query('SELECT * FROM alumnos WHERE id = ?', [id]);
    res.status(201).json(inserted);
  })
);

// GET alumnos
router.get('/', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT a.*, m.nombre as materia 
     FROM alumnos a 
     JOIN materias m ON a.materia_id = m.id
     ORDER BY a.id ASC`
  );
  res.json(rows);
}));

export default router;
