import { db } from '../config/db.js'
import { obtenerTarifaVigente } from '../services/tarifaService.js'

// 1. Listar mensualidades (opcionalmente filtradas por estado)
export function listarMensualidades(req, res) {
  const { estado } = req.query

  const filas = estado
    ? db
        .prepare('SELECT * FROM mensualidades WHERE estado = ? ORDER BY id DESC')
        .all(estado)
    : db.prepare('SELECT * FROM mensualidades ORDER BY id DESC').all()

  return res.json({ ok: true, mensualidades: filas })
}

// 2. Crear o renovar una mensualidad (por defecto 30 días desde fecha_inicio)
function capitalizarNombre(texto) {
  return String(texto || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((palabra) => palabra.charAt(0).toUpperCase() + palabra.slice(1))
    .join(' ')
}

export function crearMensualidad(req, res) {
  const { placa, propietario, telefono = '', fecha_inicio, dias = 30 } = req.body ?? {}

  if (!placa || !propietario) {
    return res.status(400).json({ error: 'La placa y el propietario son obligatorios' })
  }

  const placaNormalizada = String(placa).trim().toUpperCase()
  const inicio = fecha_inicio ? new Date(fecha_inicio) : new Date()

  if (Number.isNaN(inicio.getTime())) {
    return res.status(400).json({ error: 'La fecha_inicio no es válida' })
  }

  const fin = new Date(inicio)
  fin.setDate(fin.getDate() + Number(dias))

  const fechaInicioStr = inicio.toISOString().slice(0, 10)
  const fechaFinStr = fin.toISOString().slice(0, 10)

  // Verificar si ya tiene una mensualidad activa vigente
  const activa = db
    .prepare(
      `
      SELECT id, fecha_fin FROM mensualidades
      WHERE placa = ? AND estado = 'activa' AND date(fecha_fin) >= date(?)
      LIMIT 1
    `
    )
    .get(placaNormalizada, fechaInicioStr)

  if (activa) {
    return res.status(409).json({
      error: `La placa ${placaNormalizada} ya tiene una mensualidad activa hasta ${activa.fecha_fin}`,
    })
  }

  const tarifaMensual = obtenerTarifaVigente('mensualidad')

  const propietarioLimpio = capitalizarNombre(propietario)

  const info = db
    .prepare(
      `
      INSERT INTO mensualidades (placa, propietario, telefono, fecha_inicio, fecha_fin, valor_pagado, estado)
      VALUES (?, ?, ?, ?, ?, ?, 'activa')
    `
    )
    .run(
      placaNormalizada,
      String(propietario).trim(),
      String(telefono).trim(),
      fechaInicioStr,
      fechaFinStr,
      tarifaMensual.valor
    )

  const nueva = db
    .prepare('SELECT * FROM mensualidades WHERE id = ?')
    .get(info.lastInsertRowid)

  return res.status(201).json({
    ok: true,
    mensualidad: nueva,
  })
}

// 3. Cancelar una mensualidad
export function cancelarMensualidad(req, res) {
  const { id } = req.params

  const existe = db.prepare('SELECT id FROM mensualidades WHERE id = ?').get(id)
  if (!existe) {
    return res.status(404).json({ error: 'Mensualidad no encontrada' })
  }

  db.prepare("UPDATE mensualidades SET estado = 'cancelada' WHERE id = ?").run(id)

  return res.json({ ok: true, mensaje: 'Mensualidad cancelada correctamente' })
}

function sumarUnMesExacto(fechaStr) {
  const [anio, mes, dia] = fechaStr.split('-').map(Number)
  const ultimoDiaMesSiguiente = new Date(anio, mes + 1, 0).getDate()
  const diaFinal = Math.min(dia, ultimoDiaMesSiguiente)

  const fechaDestino = new Date(anio, mes, diaFinal)
  const y = fechaDestino.getFullYear()
  const m = String(fechaDestino.getMonth() + 1).padStart(2, '0')
  const d = String(fechaDestino.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function renovarMensualidad(req, res) {
  const { id } = req.params
  const { valor_pagado } = req.body ?? {}

  const actual = db
    .prepare('SELECT * FROM mensualidades WHERE id = ?')
    .get(Number(id))

  if (!actual) {
    return res.status(404).json({ error: 'Mensualidad no encontrada' })
  }

  const hoyStr = new Date().toISOString().slice(0, 10)
  const fechaBaseStr = actual.fecha_fin >= hoyStr ? actual.fecha_fin : hoyStr
  const nuevaFechaFin = sumarUnMesExacto(fechaBaseStr)

  const tarifaActual = obtenerTarifaVigente('mensualidad')
  const monto = Number(valor_pagado) || tarifaActual?.valor || actual.valor_pagado || 50000

  db.prepare(
    `UPDATE mensualidades
    SET fecha_fin = ?,
        valor_pagado = ?,
        estado = 'activa',
        creado_en = datetime('now')
    WHERE id = ?`
  ).run(nuevaFechaFin, monto, Number(id))

  const actualizada = db
    .prepare('SELECT * FROM mensualidades WHERE id = ?')
    .get(Number(id))

  return res.json({
    ok: true,
    mensualidad: actualizada,
  })
}