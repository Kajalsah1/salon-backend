import { Router } from 'express'
import db from '../db.js'
import { requireAdmin } from '../middleware/auth.js'

const router = Router()
const CATEGORIES = ['Hair', 'Skin', 'Nails', 'Bridal']

function validate(b) {
  if (!b.name?.trim()) return 'Service name is required'
  if (!CATEGORIES.includes(b.category)) return 'Invalid category'
  if (!Number(b.duration) || Number(b.duration) < 5) return 'Enter a valid duration in minutes'
  if (!Number(b.price) || Number(b.price) < 1) return 'Enter a valid price'
  return null
}

// GET /api/services  (public: active only)
router.get('/', async (req, res) => {
  const [rows] = await db.query('SELECT * FROM services WHERE active = TRUE ORDER BY id')
  res.json(rows)
})

// GET /api/services/all  (admin: includes inactive + booking counts)
router.get('/all', requireAdmin, async (req, res) => {
  const [rows] = await db.query(`
    SELECT s.*,
      (SELECT COUNT(*) FROM appointments a
       WHERE a.service_id = s.id AND a.status <> 'Cancelled'
       AND a.appointment_date >= CURDATE() - INTERVAL 30 DAY) AS bookings30d
    FROM services s ORDER BY s.id`)
  res.json(rows)
})

// POST /api/services  (admin)
router.post('/', requireAdmin, async (req, res) => {
  const error = validate(req.body)
  if (error) return res.status(400).json({ error })
  const { name, category, description = '', duration, price, icon = 'sparkle', active = true } = req.body
  const [result] = await db.query(
    'INSERT INTO services (name, category, description, duration_min, price, icon, active) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [name.trim(), category, description, Number(duration), Number(price), icon, !!active]
  )
  const [rows] = await db.query('SELECT * FROM services WHERE id = ?', [result.insertId])
  res.status(201).json(rows[0])
})

// PUT /api/services/:id  (admin)
router.put('/:id', requireAdmin, async (req, res) => {
  const error = validate(req.body)
  if (error) return res.status(400).json({ error })
  const { name, category, description = '', duration, price, active = true } = req.body
  const [result] = await db.query(
    'UPDATE services SET name = ?, category = ?, description = ?, duration_min = ?, price = ?, active = ? WHERE id = ?',
    [name.trim(), category, description, Number(duration), Number(price), !!active, req.params.id]
  )
  if (!result.affectedRows) return res.status(404).json({ error: 'Service not found' })
  const [rows] = await db.query('SELECT * FROM services WHERE id = ?', [req.params.id])
  res.json(rows[0])
})

// DELETE /api/services/:id  (admin)
router.delete('/:id', requireAdmin, async (req, res) => {
  const [[{ c }]] = await db.query('SELECT COUNT(*) AS c FROM appointments WHERE service_id = ?', [req.params.id])
  if (c > 0) return res.status(409).json({ error: 'This service has bookings. Turn it off instead of deleting.' })
  const [result] = await db.query('DELETE FROM services WHERE id = ?', [req.params.id])
  if (!result.affectedRows) return res.status(404).json({ error: 'Service not found' })
  res.json({ ok: true })
})

export default router
