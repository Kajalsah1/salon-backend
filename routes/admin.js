import { Router } from 'express'
import db from '../db.js'
import { requireAdmin } from '../middleware/auth.js'

const router = Router()

// GET /api/admin/stats  (dashboard numbers)
router.get('/stats', requireAdmin, async (req, res) => {
  const [[today]] = await db.query(`
    SELECT COUNT(*) AS total,
           COALESCE(SUM(a.status = 'Cancelled'), 0) AS cancelled,
           COALESCE(SUM(CASE WHEN a.status <> 'Cancelled' THEN s.price END), 0) AS revenue
    FROM appointments a JOIN services s ON s.id = a.service_id
    WHERE a.appointment_date = CURDATE()`)

  const [[newCustomers]] = await db.query(
    "SELECT COUNT(*) AS c FROM users WHERE role = 'customer' AND created_at >= NOW() - INTERVAL 7 DAY"
  )

  const [week] = await db.query(`
    SELECT DAYOFWEEK(appointment_date) - 1 AS d, COUNT(*) AS c
    FROM appointments
    WHERE status <> 'Cancelled' AND YEARWEEK(appointment_date, 0) = YEARWEEK(CURDATE(), 0)
    GROUP BY d`)
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const weekly = names.map((day, i) => ({ day, count: Number(week.find((w) => w.d === i)?.c ?? 0) }))

  const [top] = await db.query(`
    SELECT s.id, s.name, COUNT(a.id) AS count
    FROM services s
    LEFT JOIN appointments a ON a.service_id = s.id AND a.status <> 'Cancelled'
      AND a.appointment_date >= CURDATE() - INTERVAL 30 DAY
    GROUP BY s.id ORDER BY count DESC LIMIT 4`)

  res.json({
    todayTotal: Number(today.total),
    todayCancelled: Number(today.cancelled),
    todayRevenue: Number(today.revenue),
    newCustomers: Number(newCustomers.c),
    weekly,
    topServices: top.map((t) => ({ ...t, count: Number(t.count) })),
  })
})

// GET /api/admin/customers  (all customers with booking summary)
router.get('/customers', requireAdmin, async (req, res) => {
  const [rows] = await db.query(`
    SELECT u.id, u.name, u.email, u.created_at AS joined,
           COUNT(a.id) AS bookings,
           COALESCE(SUM(a.status = 'Completed'), 0) AS completed,
           COALESCE(SUM(a.status = 'Cancelled'), 0) AS cancelled,
           COALESCE(SUM(CASE WHEN a.status = 'Completed' THEN s.price END), 0) AS spent,
           MAX(CASE WHEN a.status <> 'Cancelled' THEN a.appointment_date END) AS lastVisit
    FROM users u
    LEFT JOIN appointments a ON a.user_id = u.id
    LEFT JOIN services s ON s.id = a.service_id
    WHERE u.role = 'customer'
    GROUP BY u.id
    ORDER BY u.created_at DESC`)
  res.json(rows.map((r) => ({
    ...r,
    bookings: Number(r.bookings),
    completed: Number(r.completed),
    cancelled: Number(r.cancelled),
    spent: Number(r.spent),
  })))
})

// GET /api/admin/customers/:id/bookings  (one customer's booking history)
router.get('/customers/:id/bookings', requireAdmin, async (req, res) => {
  const [rows] = await db.query(
    `SELECT a.id, a.appointment_date AS date, TIME_FORMAT(a.start_time, '%H:%i') AS time, a.status,
            s.name AS serviceName, s.price, st.name AS stylistName
     FROM appointments a
     JOIN services s ON s.id = a.service_id
     LEFT JOIN staff st ON st.id = a.staff_id
     WHERE a.user_id = ?
     ORDER BY a.appointment_date DESC, a.start_time DESC`,
    [req.params.id]
  )
  res.json(rows)
})

export default router
