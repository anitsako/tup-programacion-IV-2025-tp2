import { Router } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { pool } from './db.js';

const router = Router();

const round = (num, d) => Math.round(num * 10 ** d) / 10 ** d;
const calcPerimetro = (base, altura) => round(2 * (base + altura), 4);
const calcSuperficie = (base, altura) => round(base * altura, 6);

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

// Validadores
const POSITIVE_FLOAT_SAFE = { gt: 0, lt: 1e9 };

const idParam = [ param('id').isInt({ min: 1 }).toInt() ];

const createValidator = [
  body('base').exists().withMessage('base requerida').isFloat(POSITIVE_FLOAT_SAFE).toFloat(),
  body('altura').exists().withMessage('altura requerida').isFloat(POSITIVE_FLOAT_SAFE).toFloat(),
  body('perimetro').optional().custom(() => { throw new Error('No enviar perimetro: se calcula server-side'); }),
  body('superficie').optional().custom(() => { throw new Error('No enviar superficie: se calcula server-side'); })
];

const updateValidator = [
  idParam[0],
  body('base').optional().isFloat(POSITIVE_FLOAT_SAFE).toFloat(),
  body('altura').optional().isFloat(POSITIVE_FLOAT_SAFE).toFloat(),
  body('perimetro').optional().custom(() => { throw new Error('No enviar perimetro: se calcula server-side'); }),
  body('superficie').optional().custom(() => { throw new Error('No enviar superficie: se calcula server-side'); })
];

const listQueryValidator = [
  query('minArea').optional().isFloat(POSITIVE_FLOAT_SAFE).toFloat(),
  query('maxArea').optional().isFloat(POSITIVE_FLOAT_SAFE).toFloat(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('offset').optional().isInt({ min: 0 }).toInt(),
  query('sortBy').optional().isIn(['id','base','altura','perimetro','superficie']),
  query('order').optional().isIn(['asc','desc']).toLowerCase(),
  query(['minArea','maxArea']).custom((_, { req }) => {
    const { minArea, maxArea } = req.query;
    if (minArea !== undefined && maxArea !== undefined && Number(minArea) > Number(maxArea)) {
      throw new Error('minArea no puede ser mayor que maxArea');
    }
    return true;
  })
];

//Endpoints
// POST /rectangulos  (solo base/altura; calcula p y s)
router.post('/', createValidator, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const { base, altura } = req.body;

  const perimetro = calcPerimetro(base, altura);
  const superficie = calcSuperficie(base, altura);

  const [result] = await pool.query(
    `INSERT INTO rectangulos (base, altura, perimetro, superficie) VALUES (?, ?, ?, ?)`,
    [base, altura, perimetro, superficie]
  );
  const id = result.insertId;
  const [[inserted]] = await pool.query(`SELECT * FROM rectangulos WHERE id = ?`, [id]);
  res.status(201).json(inserted);
}));

// GET /rectangulos?minArea&maxArea&limit&offset&sortBy&order
router.get('/', listQueryValidator, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const { minArea, maxArea, limit = 50, offset = 0, sortBy = 'id', order = 'asc' } = req.query;

  let sql = `SELECT * FROM rectangulos`;
  const params = [];
  const wh = [];
  if (minArea) { wh.push(`superficie >= ?`); params.push(minArea); }
  if (maxArea) { wh.push(`superficie <= ?`); params.push(maxArea); }
  if (wh.length) sql += ` WHERE ` + wh.join(' AND ');

  sql += ` ORDER BY ${sortBy} ${order.toUpperCase()} LIMIT ? OFFSET ?`;
  params.push(Number(limit), Number(offset));

  const [rows] = await pool.query(sql, params);
  res.json({ items: rows, pagination: { limit: Number(limit), offset: Number(offset) } });
}));

// GET /rectangulos/:id
router.get('/:id', idParam, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const id = req.params.id;
  const [[row]] = await pool.query(`SELECT * FROM rectangulos WHERE id = ?`, [id]);
  if (!row) return res.status(404).json({ error: 'No encontrado' });
  res.json(row);
}));

// PUT /rectangulos/:id  (actualiza base/altura y recalcula)
router.put('/:id', updateValidator, asyncHandler(async (req, res) => {
  throwIfInvalid(req);

  const id = req.params.id;
  const [[existe]] = await pool.query(`SELECT * FROM rectangulos WHERE id = ?`, [id]);
  if (!existe) return res.status(404).json({ error: 'No encontrado' });

  if (req.body.base === undefined && req.body.altura === undefined) {
    const err = new Error('Enviar al menos uno de: base, altura');
    err.type = 'validation';
    throw err;
  }

  const base = req.body.base ?? Number(existe.base);
  const altura = req.body.altura ?? Number(existe.altura);

  const perimetro = calcPerimetro(base, altura);
  const superficie = calcSuperficie(base, altura);

  await pool.query(
    `UPDATE rectangulos SET base = ?, altura = ?, perimetro = ?, superficie = ? WHERE id = ?`,
    [base, altura, perimetro, superficie, id]
  );

  const [[updated]] = await pool.query(`SELECT * FROM rectangulos WHERE id = ?`, [id]);
  res.json(updated);
}));

// DELETE /rectangulos/:id
router.delete('/:id', idParam, asyncHandler(async (req, res) => {
  throwIfInvalid(req);
  const id = req.params.id;
  const [result] = await pool.query(`DELETE FROM rectangulos WHERE id = ?`, [id]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'No encontrado' });
  res.status(204).send();
}));

export default router;
