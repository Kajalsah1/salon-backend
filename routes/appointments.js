import { Router } from 'express'
import db from '../db.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

const SLOTS = ['10:00', '10:45', '11:30', '12:15', '13:00', '13:45', '14:30', '15:15', '16:00', '16:45', '17:30', '18:15']
const CLOSING = 19 * 60 // 7 PM
const STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled', 'No-show']
const NOTICE_HOURS = Number(process.env.CANCEL_NOTICE_HOURS || 2) // minimum notice to cancel or reschedule

const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dayOfWeek = (date) => new Date(date + 'T00:00:00').getDay()

// True if the appointment starts in less than NOTICE_HOURS from now
function withinNotice(date, time) {
  const start = new Date(`${date}T${time}:00`)
  return start.getTime() - Date.now() < NOTICE_HOURS * 60 * 60 * 1000
}
const noticeError = `Changes can only be made up to ${NOTICE_HOURS} hours before the appointment. Please call the salon.`

function isBookableDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  return date >= todayKey() && dayOfWeek(date) !== 6 // closed Saturdays
}

// Staff working that day + that day's appointments (optionally ignoring one booking)
async function loadDay(date, excludeId = 0) {
  const dow = dayOfWeek(date)
  const [staff] = await db.query('SELECT id, working_days FROM staff')
  const working = staff.filter((s) => s.working_days.split(',').map(Number).includes(dow)).map((s) => s.id)
  const [appts] = await db.query(
    `SELECT staff_id, TIME_FORMAT(start_time, '%H:%i') AS s, TIME_FORMAT(end_time, '%H:%i') AS e
     FROM appointments WHERE appointment_date = ? AND status <> 'Cancelled' AND id <> ?`,
    [date, Number(excludeId) || 0]
  )
  return { working, appts }
}

function freeStaff(day, start, end, staffId) {
  const candidates = staffId ? day.working.filter((id) => id === Number(staffId)) : day.working
  return candidates.find((id) => !day.appts.some((a) => a.staff_id === id && toMin(a.s) < end && toMin(a.e) > start)) ?? null
}

function isPastTimeToday(date, start) {
  if (date !== todayKey()) return false
  const now = new Date()
  return start <= now.getHours() * 60 + now.getMinutes()
}

async function getBooking(id) {
  const [rows] = await db.query(
    `SELECT a.id, a.appointment_date AS date, TIME_FORMAT(a.start_time, '%H:%i') AS time, a.status,
            s.id AS serviceId, s.name AS serviceName, s.price, st.name AS stylistName
     FROM appointments a JOIN services s ON s.id = a.service_id LEFT JOIN staff st ON st.id = a.staff_id
     WHERE a.id = ?`,
    [id]
  )
  return rows[0]
}

// GET /api/appointments/availability?date=...&serviceId=...&staffId=...&excludeId=...
router.get('/availability', async (req, res) => {
  const { date, serviceId, staffId, excludeId } = req.query
  const [svc] = await db.query('SELECT duration_min FROM services WHERE id = ? AND active = TRUE', [serviceId])
  if (!svc[0]) return res.status(404).json({ error: 'Service not found' })
  if (!isBookableDate(date)) return res.json({ date, slots: SLOTS.map((time) => ({ time, available: false })) })

  const day = await loadDay(date, excludeId)
  const duration = svc[0].duration_min
  const slots = SLOTS.map((time) => {
    const start = toMin(time), end = start + duration
    const available = end <= CLOSING && !isPastTimeToday(date, start) && freeStaff(day, start, end, staffId) !== null
    return { time, available }
  })
  res.json({ date, slots })
})

// POST /api/appointments  (customer books)
router.post('/', requireAuth, async (req, res) => {
  const { serviceId, staffId = null, date, time } = req.body
  const [svc] = await db.query('SELECT * FROM services WHERE id = ? AND active = TRUE', [serviceId])
  if (!svc[0]) return res.status(404).json({ error: 'Service not found' })
  if (!isBookableDate(date)) return res.status(400).json({ error: 'The salon is closed on that date' })
  if (!SLOTS.includes(time)) return res.status(400).json({ error: 'Invalid time slot' })

  const start = toMin(time), end = start + svc[0].duration_min
  if (end > CLOSING || isPastTimeToday(date, start)) return res.status(400).json({ error: 'That time is not available' })

  const day = await loadDay(date)
  const assigned = freeStaff(day, start, end, staffId)
  if (!assigned) return res.status(409).json({ error: 'Sorry, that slot was just booked. Please pick another time.' })

  const [result] = await db.query(
    'INSERT INTO appointments (user_id, service_id, staff_id, appointment_date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.user.id, serviceId, assigned, date, time, fromMin(end), 'Confirmed']
  )
  res.status(201).json(await getBooking(result.insertId))
})

// GET /api/appointments/mine
router.get('/mine', requireAuth, async (req, res) => {
  const [rows] = await db.query(
    `SELECT a.id, a.appointment_date AS date, TIME_FORMAT(a.start_time, '%H:%i') AS time, a.status,
            a.staff_id AS staffId, s.id AS serviceId, s.name AS serviceName, s.price,
            s.duration_min AS duration, st.name AS stylistName
     FROM appointments a JOIN services s ON s.id = a.service_id LEFT JOIN staff st ON st.id = a.staff_id
     WHERE a.user_id = ? ORDER BY a.appointment_date DESC, a.start_time DESC`,
    [req.user.id]
  )
  res.json(rows.map((r) => ({
    ...r,
    canChange: ['Pending', 'Confirmed'].includes(r.status) && !withinNotice(r.date, r.time),
  })))
})

// PATCH /api/appointments/:id/reschedule  (customer moves own booking)
router.patch('/:id/reschedule', requireAuth, async (req, res) => {
  const { date, time, staffId = null } = req.body
  const [rows] = await db.query(
    `SELECT a.id, a.appointment_date AS date, TIME_FORMAT(a.start_time, '%H:%i') AS time, s.duration_min
     FROM appointments a JOIN services s ON s.id = a.service_id
     WHERE a.id = ? AND a.user_id = ? AND a.status IN ('Pending', 'Confirmed')`,
    [req.params.id, req.user.id]
  )
  const appt = rows[0]
  if (!appt) return res.status(404).json({ error: 'Booking not found or cannot be rescheduled' })
  if (withinNotice(appt.date, appt.time)) return res.status(400).json({ error: noticeError })
  if (!isBookableDate(date)) return res.status(400).json({ error: 'The salon is closed on that date' })
  if (!SLOTS.includes(time)) return res.status(400).json({ error: 'Invalid time slot' })

  const start = toMin(time), end = start + appt.duration_min
  if (end > CLOSING || isPastTimeToday(date, start)) return res.status(400).json({ error: 'That time is not available' })

  const day = await loadDay(date, appt.id) // ignore the booking being moved
  const assigned = freeStaff(day, start, end, staffId)
  if (!assigned) return res.status(409).json({ error: 'Sorry, that slot is taken. Please pick another time.' })

  await db.query(
    'UPDATE appointments SET appointment_date = ?, start_time = ?, end_time = ?, staff_id = ? WHERE id = ?',
    [date, time, fromMin(end), assigned, appt.id]
  )
  res.json(await getBooking(appt.id))
})

// PATCH /api/appointments/:id/cancel  (customer cancels own booking)
router.patch('/:id/cancel', requireAuth, async (req, res) => {
  const [rows] = await db.query(
    `SELECT id, appointment_date AS date, TIME_FORMAT(start_time, '%H:%i') AS time FROM appointments
     WHERE id = ? AND user_id = ? AND status IN ('Pending', 'Confirmed')`,
    [req.params.id, req.user.id]
  )
  const appt = rows[0]
  if (!appt) return res.status(404).json({ error: 'Booking not found or cannot be cancelled' })
  if (withinNotice(appt.date, appt.time)) return res.status(400).json({ error: noticeError })

  await db.query(`UPDATE appointments SET status = 'Cancelled' WHERE id = ?`, [appt.id])
  res.json({ ok: true })
})

// GET /api/appointments?date=...  (admin)
router.get('/', requireAdmin, async (req, res) => {
  const date = req.query.date || todayKey()
  const [rows] = await db.query(
    `SELECT a.id, a.appointment_date AS date, TIME_FORMAT(a.start_time, '%H:%i') AS start,
            TIME_FORMAT(a.end_time, '%H:%i') AS end, a.status, a.staff_id AS staffId,
            u.name AS customer, s.id AS serviceId, s.name AS serviceName, s.price, st.name AS stylistName
     FROM appointments a
     JOIN users u ON u.id = a.user_id
     JOIN services s ON s.id = a.service_id
     LEFT JOIN staff st ON st.id = a.staff_id
     WHERE a.appointment_date = ? ORDER BY a.start_time`,
    [date]
  )
  res.json(rows)
})

// PATCH /api/appointments/:id/status  (admin)
router.patch('/:id/status', requireAdmin, async (req, res) => {
  if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' })
  const [result] = await db.query('UPDATE appointments SET status = ? WHERE id = ?', [req.body.status, req.params.id])
  if (!result.affectedRows) return res.status(404).json({ error: 'Booking not found' })
  res.json({ ok: true })
})

export default router
