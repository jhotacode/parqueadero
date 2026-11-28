import crypto from 'node:crypto'
import { db } from '../config/db.js'

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex')
}

export function ensureDefaultUser() {
  const count = db.prepare('SELECT COUNT(*) AS total FROM usuarios').get()
  if (count.total === 0) {
    db.prepare(
      `
      INSERT INTO usuarios (nombre, usuario, password_hash, rol, activo)
      VALUES (?, ?, ?, ?, 1)
    `
    ).run('Administrador', 'admin', hashPassword('1234'), 'admin')
  }
}

export function login(req, res) {
  const { usuario, password } = req.body ?? {}

  if (!usuario || !password) {
    return res.status(400).json({ error: 'Debes enviar usuario y password' })
  }

  const fila = db
    .prepare(
      `
      SELECT id, nombre, usuario, password_hash, rol, activo
      FROM usuarios
      WHERE usuario = ?
      LIMIT 1
    `
    )
    .get(String(usuario).trim())

  if (!fila || fila.activo !== 1) {
    return res.status(401).json({ error: 'Credenciales inválidas' })
  }

  if (fila.password_hash !== hashPassword(String(password))) {
    return res.status(401).json({ error: 'Credenciales inválidas' })
  }

  return res.json({
    ok: true,
    usuario: {
      id: fila.id,
      nombre: fila.nombre,
      usuario: fila.usuario,
      rol: fila.rol,
    },
  })
}