import 'dotenv/config'
import bcrypt from 'bcryptjs'
import db from './db.js'

// Usage: node createStaffLogin.js <staffId> <email> <password>
const [staffId, email, password] = process.argv.slice(2)
if (!staffId || !email || !password) {
  console.log('Usage: node createStaffLogin.js <staffId> <email> <password>')
  process.exit(1)
}

try {
  const [rows] = await db.query('SELECT id, name, user_id FROM staff WHERE id = ?', [staffId])
  const stylist = rows[0]
  if (!stylist) throw new Error(`No stylist with id ${staffId}`)
  if (stylist.user_id) throw new Error(`${stylist.name} already has a login`)

  const hash = await bcrypt.hash(password, 10)
  const [result] = await db.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'staff')",
    [stylist.name, email.trim().toLowerCase(), hash]
  )
  await db.query('UPDATE staff SET user_id = ? WHERE id = ?', [result.insertId, stylist.id])
  console.log(`Staff login created for ${stylist.name}: ${email}`)
} catch (err) {
  console.error('Error:', err.message)
} finally {
  await db.end()
}
