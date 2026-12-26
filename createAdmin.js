import bcrypt from 'bcryptjs'
import db from './db.js'

const [name, email, password] = process.argv.slice(2)
if (!name || !email || !password) {
  console.log('Usage: node createAdmin.js "Full Name" email password')
  process.exit(1)
}

const hash = await bcrypt.hash(password, 10)
await db.query(
  `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin'`,
  [name, email.toLowerCase(), hash]
)
console.log(`Admin ready: ${email}`)
await db.end()
