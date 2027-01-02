import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import authRoutes from './routes/auth.js'
import serviceRoutes from './routes/services.js'
import staffRoutes from './routes/staff.js'
import appointmentRoutes from './routes/appointments.js'
import adminRoutes from './routes/admin.js'
import staffPortalRoutes from './routes/staffPortal.js'

const app = express()
app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json())

app.get('/api/health', (req, res) => res.json({ ok: true }))
app.use('/api/auth', authRoutes)
app.use('/api/services', serviceRoutes)
app.use('/api/staff', staffRoutes)
app.use('/api/appointments', appointmentRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/staff-portal', staffPortalRoutes)

// 404 for unknown API routes
app.use((req, res) => res.status(404).json({ error: 'Not found' }))

// Any unexpected error ends up here
app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: 'Something went wrong on the server' })
})

const PORT = process.env.PORT || 5000
app.listen(PORT, (err) => {
  if (err) return console.error(`Port ${PORT} is busy. Stop the other server first.`, err.message)
  console.log(`API running on http://localhost:${PORT}`)
})
