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

export default router
