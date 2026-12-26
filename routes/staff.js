import { Router } from 'express'
import db from '../db.js'
import { requireAdmin } from '../middleware/auth.js'

const router = Router()

const format = (s) => ({
  ...s,
  rating: s.rating ? Number(s.rating) : null,
  skills: s.skills ? s.skills.split(',').map((x) => x.trim()).filter(Boolean) : [],
  workingDays: s.working_days.split(',').filter(Boolean).map(Number),
  today: Number(s.today ?? 0),
  month: Number(s.month ?? 0),
})

// GET /api/staff  (public)
router.get('/', async (req, res) => {
  const [rows] = await db.query(`
    SELECT st.*,
      (SELECT COUNT(*) FROM appointments a WHERE a.staff_id = st.id AND a.status <> 'Cancelled'
       AND a.appointment_date = CURDATE()) AS today,
      (SELECT COUNT(*) FROM appointments a WHERE a.staff_id = st.id AND a.status <> 'Cancelled'
       AND YEAR(a.appointment_date) = YEAR(CURDATE()) AND MONTH(a.appointment_date) = MONTH(CURDATE())) AS month
    FROM staff st ORDER BY st.id`)
  res.json(rows.map(format))
})

// POST /api/staff  (admin)
router.post('/', requireAdmin, async (req, res) => {
  const { name, role, skills = [] } = req.body
  if (!name?.trim() || !role?.trim()) return res.status(400).json({ error: 'Name and role are required' })
  const [result] = await db.query(
    'INSERT INTO staff (name, role, skills, working_days) VALUES (?, ?, ?, ?)',
    [name.trim(), role.trim(), skills.join(','), '0,1,2,3,4,5']
  )
  const [rows] = await db.query('SELECT * FROM staff WHERE id = ?', [result.insertId])
  res.status(201).json(format(rows[0]))
})

// PUT /api/staff/:id/days  (admin: update working days)
router.put('/:id/days', requireAdmin, async (req, res) => {
  const days = (req.body.workingDays || []).filter((d) => d >= 0 && d <= 6).sort()
  const [result] = await db.query('UPDATE staff SET working_days = ? WHERE id = ?', [days.join(','), req.params.id])
  if (!result.affectedRows) return res.status(404).json({ error: 'Staff not found' })
  res.json({ ok: true, workingDays: days })
})

export default router
