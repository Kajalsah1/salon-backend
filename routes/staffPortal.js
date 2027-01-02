import { Router } from 'express'
import db from '../db.js'
import { requireStaff } from '../middleware/auth.js'

const router = Router()
router.use(requireStaff) // every route below needs a staff login

const STAFF_STATUSES = ['Confirmed', 'Completed', 'No-show']
const notLinked = { error: 'Your login is not linked to a stylist yet. Please ask the salon owner.' }

// The stylist record linked to the logged-in staff user
async function myStaff(userId) {
  const [rows] = await db.query(
    'SELECT id, name, role, working_days AS workingDays FROM staff WHERE user_id = ?',
    [userId]
  )
  return rows[0]
}

// GET /api/staff-portal/me
router.get('/me', async (req, res) => {
  const me = await myStaff(req.user.id)
  if (!me) return res.status(404).json(notLinked)
  res.json(me)
})

// GET /api/staff-portal/appointments?date=YYYY-MM-DD  (only this stylist's bookings)
router.get('/appointments', async (req, res) => {
  const me = await myStaff(req.user.id)
  if (!me) return res.status(404).json(notLinked)
  const { date } = req.query
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return res.status(400).json({ error: 'Invalid date' })

  const [rows] = await db.query(
    `SELECT a.id, a.appointment_date AS date, TIME_FORMAT(a.start_time, '%H:%i') AS start,
            TIME_FORMAT(a.end_time, '%H:%i') AS end, a.status,
            u.name AS customer, u.email AS customerEmail, s.name AS serviceName, s.price
     FROM appointments a
     JOIN users u ON u.id = a.user_id
     JOIN services s ON s.id = a.service_id
     WHERE a.staff_id = ? AND a.appointment_date = ?
     ORDER BY a.start_time`,
    [me.id, date]
  )
  res.json(rows)
})

// PATCH /api/staff-portal/appointments/:id/status  (Completed / No-show / back to Confirmed)
router.patch('/appointments/:id/status', async (req, res) => {
  const me = await myStaff(req.user.id)
  if (!me) return res.status(404).json(notLinked)
  const { status } = req.body
  if (!STAFF_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' })

  const [result] = await db.query(
    `UPDATE appointments SET status = ? WHERE id = ? AND staff_id = ? AND status <> 'Cancelled'`,
    [status, req.params.id, me.id]
  )
  if (!result.affectedRows) return res.status(404).json({ error: 'Booking not found' })
  res.json({ ok: true })
})

// PUT /api/staff-portal/days  body: { days: [0, 1, 2] }  (0 = Sunday ... 5 = Friday)
router.put('/days', async (req, res) => {
  const me = await myStaff(req.user.id)
  if (!me) return res.status(404).json(notLinked)
  const { days } = req.body
  if (!Array.isArray(days) || !days.length || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 5)) {
    return res.status(400).json({ error: 'Choose at least one working day (Sunday to Friday)' })
  }
  const value = [...new Set(days)].sort((a, b) => a - b).join(',')
  await db.query('UPDATE staff SET working_days = ? WHERE id = ?', [value, me.id])
  res.json({ workingDays: value })
})

export default router
