import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import db from '../db.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

const sign = (u) =>
  jwt.sign({ id: u.id, name: u.name, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' })
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role })

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body
  if (!name?.trim() || !email || !password) return res.status(400).json({ error: 'Name, email and password are required' })
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email' })
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' })

  const cleanEmail = email.trim().toLowerCase()
  const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [cleanEmail])
  if (existing.length) return res.status(409).json({ error: 'An account with this email already exists' })

  const hash = await bcrypt.hash(password, 10)
  const [result] = await db.query('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name.trim(), cleanEmail, hash])
  const user = { id: result.insertId, name: name.trim(), email: cleanEmail, role: 'customer' }
  res.status(201).json({ token: sign(user), user })
})

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' })

  const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()])
  const user = rows[0]
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Incorrect email or password' })
  }
  res.json({ token: sign(user), user: publicUser(user) })
})

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id])
  if (!rows[0]) return res.status(404).json({ error: 'User not found' })
  res.json(publicUser(rows[0]))
})

export default router
