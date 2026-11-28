import crypto from 'node:crypto'
import { db } from '../config/db.js'
import { calcularCobro } from '../services/tarifaService.js'

// 1. Listar tickets (por defecto los que están actualmente en el parqueadero)
export function listarTickets(req, res) {
  const { estado = 'en_parqueadero' } = req.query

  const filas = db
    .prepare(
      `
      SELECT id, codigo_qr, placa, casillero, hora_entrada, hora_salida, 
             modalidad_cobro, minutos_totales, tarifa_aplicada, 
             total_cobrado, estado, usuario_id
      FROM tickets
      WHERE estado = ?
      ORDER BY id DESC
    `
    )
    .all(estado)

  return res.json({ ok: true, tickets: filas })
}

// 2. Registrar entrada de vehículo
export function registrarEntrada(req, res) {
  const { placa, modalidad_cobro = 'hora', casillero = null, usuario_id = null } = req.body ?? {}

  if (!placa || !String(placa).trim()) {
    return res.status(400).json({ error: 'La placa es obligatoria' })
  }

  const placaNormalizada = String(placa).trim().toUpperCase()
  const hoy = new Date().toISOString().slice(0, 10)

  // Paso A: Buscar primero si tiene mensualidad activa y vigente
  const mensualidadActiva = db
    .prepare(
      `
      SELECT id, propietario, fecha_inicio, fecha_fin 
      FROM mensualidades 
      WHERE placa = ? 
        AND estado = 'activa' 
        AND date(?) BETWEEN date(fecha_inicio) AND date(fecha_fin)
      LIMIT 1
    `
    )
    .get(placaNormalizada, hoy)

  // Si ES mensualidad activa: NO se crea ticket de cobro y se devuelve la alerta
  if (mensualidadActiva) {
    return res.status(200).json({
      ok: true,
      esMensualidad: true,
      alerta: `Vehículo con MENSUALIDAD ACTIVA a nombre de ${mensualidadActiva.propietario} (vigente hasta ${mensualidadActiva.fecha_fin}). No requiere ticket de cobro.`,
      mensualidad: mensualidadActiva,
      ticket: null,
    })
  }

  // Paso B: Verificar si tuvo mensualidad pero ya venció (para avisar al operador)
  const mensualidadVencida = db
    .prepare(
      `
      SELECT id, propietario, fecha_fin 
      FROM mensualidades 
      WHERE placa = ? 
        AND (estado = 'vencida' OR date(fecha_fin) < date(?))
      ORDER BY fecha_fin DESC
      LIMIT 1
    `
    )
    .get(placaNormalizada, hoy)

  // Paso C: Verificar si el vehículo ya tiene un ticket abierto adentro
  const ticketActivo = db
    .prepare(
      `
      SELECT id, codigo_qr, hora_entrada 
      FROM tickets 
      WHERE placa = ? AND estado = 'en_parqueadero'
      LIMIT 1
    `
    )
    .get(placaNormalizada)

  if (ticketActivo) {
    return res.status(409).json({
      error: `El vehículo ${placaNormalizada} ya se encuentra en el parqueadero`,
      ticket: ticketActivo,
    })
  }

  // Paso D: Validar modalidad para cobro normal (solo hora o dia)
  if (!['hora', 'dia'].includes(modalidad_cobro)) {
    return res.status(400).json({ error: 'Modalidad de cobro no válida. Usa: hora o dia' })
  }

  // Paso E: Crear el ticket de cobro
  const codigoQr = `TKT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
  const horaEntrada = new Date().toISOString()
  const casilleroLimpio = casillero ? String(casillero).trim().toUpperCase() : null

  const info = db
    .prepare(
      `
      INSERT INTO tickets (codigo_qr, placa, casillero, hora_entrada, modalidad_cobro, estado, usuario_id)
      VALUES (?, ?, ?, ?, ?, 'en_parqueadero', ?)
    `
    )
    .run(codigoQr, placaNormalizada, casilleroLimpio, horaEntrada, modalidad_cobro, usuario_id)

  const nuevoTicket = db
    .prepare('SELECT * FROM tickets WHERE id = ?')
    .get(info.lastInsertRowid)

  return res.status(201).json({
    ok: true,
    esMensualidad: false,
    alerta: mensualidadVencida
      ? `Atención: La mensualidad de este vehículo venció el ${mensualidadVencida.fecha_fin}. Se generó ticket por ${modalidad_cobro}.`
      : null,
    ticket: nuevoTicket,
  })
}

// 3. Registrar salida y liquidar cobro (busca por placa o codigo_qr)
export function registrarSalida(req, res) {
  const { placa, codigo_qr } = req.body ?? {}

  if (!placa && !codigo_qr) {
    return res.status(400).json({ error: 'Debes enviar la placa o el codigo_qr' })
  }

  const ticket = codigo_qr
    ? db
        .prepare("SELECT * FROM tickets WHERE codigo_qr = ? AND estado = 'en_parqueadero'")
        .get(String(codigo_qr).trim())
    : db
        .prepare("SELECT * FROM tickets WHERE placa = ? AND estado = 'en_parqueadero'")
        .get(String(placa).trim().toUpperCase())

  if (!ticket) {
    return res.status(404).json({ error: 'No se encontró un ticket activo para este vehículo' })
  }

  const horaSalidaDate = new Date()
  const horaEntradaDate = new Date(ticket.hora_entrada)
  const diffMs = Math.max(0, horaSalidaDate.getTime() - horaEntradaDate.getTime())
  const minutosTotales = Math.max(1, Math.ceil(diffMs / 60000))

  const calculo = calcularCobro({
    modalidad: ticket.modalidad_cobro,
    minutos: minutosTotales,
  })

  const horaSalida = horaSalidaDate.toISOString()

  db.prepare(
    `
    UPDATE tickets
    SET hora_salida = ?,
        minutos_totales = ?,
        tarifa_aplicada = ?,
        total_cobrado = ?,
        estado = 'pagado'
    WHERE id = ?
  `
  ).run(horaSalida, minutosTotales, calculo.tarifaAplicada, calculo.totalCobrado, ticket.id)

  const ticketActualizado = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticket.id)

  return res.json({
    ok: true,
    ticket: ticketActualizado,
  })
}

// 4. Anular un ticket por error de digitación
export function anularTicket(req, res) {
  const { id } = req.params

  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
  if (!ticket) {
    return res.status(404).json({ error: 'Ticket no encontrado' })
  }

  if (ticket.estado !== 'en_parqueadero') {
    return res.status(400).json({ error: 'Solo se pueden anular tickets que estén en el parqueadero' })
  }

  db.prepare("UPDATE tickets SET estado = 'anulado' WHERE id = ?").run(id)

  return res.json({ ok: true, mensaje: 'Ticket anulado correctamente' })
}

export function procesarMovimiento(req, res) {
  const { codigo, modalidad_forzada = null, casillero = null, confirmar = false, usuario_id = null } = req.body ?? {}

  if (!codigo || !String(codigo).trim()) {
    return res.status(400).json({ error: 'Debes ingresar o escanear una placa o código' })
  }

  const entradaLimpia = String(codigo).trim().toUpperCase()
  if (!entradaLimpia.startsWith('TKT-') && entradaLimpia.length > 6) {
    return res.status(400).json({ error: 'La placa no puede tener más de 6 caracteres' })
  }

  const hoy = new Date().toISOString().slice(0, 10)

  // A. Buscar si corresponde a un ticket activo (por codigo_qr o por placa)
  const ticketActivo = entradaLimpia.startsWith('TKT-')
    ? db
        .prepare("SELECT * FROM tickets WHERE codigo_qr = ? AND estado = 'en_parqueadero' LIMIT 1")
        .get(entradaLimpia)
    : db
        .prepare("SELECT * FROM tickets WHERE placa = ? AND estado = 'en_parqueadero' LIMIT 1")
        .get(entradaLimpia)

  // Si estaba adentro -> Calcular cobro primero; solo guardar en BD si confirmar === true
  if (ticketActivo) {
    const horaSalidaDate = new Date()
    const horaEntradaDate = new Date(ticketActivo.hora_entrada)
    const diffMs = Math.max(0, horaSalidaDate.getTime() - horaEntradaDate.getTime())
    const minutosTotales = Math.max(1, Math.ceil(diffMs / 60000))

    const calculo = calcularCobro({
      modalidad: ticketActivo.modalidad_cobro,
      minutos: minutosTotales,
    })

    // Paso previo: devolver cotización sin afectar contabilidad
    if (!confirmar) {
      return res.json({
        ok: true,
        accion: 'confirmar_salida',
        preliquidacion: {
          ...ticketActivo,
          hora_salida_estimada: horaSalidaDate.toISOString(),
          minutos_totales: minutosTotales,
          tarifa_aplicada: calculo.tarifaAplicada,
          total_cobrado: calculo.totalCobrado,
        },
      })
    }

    // Confirmado: guardar el pago en la base de datos
    const horaSalida = horaSalidaDate.toISOString()

    db.prepare(
      `
      UPDATE tickets
      SET hora_salida = ?,
          minutos_totales = ?,
          tarifa_aplicada = ?,
          total_cobrado = ?,
          estado = 'pagado'
      WHERE id = ?
    `
    ).run(horaSalida, minutosTotales, calculo.tarifaAplicada, calculo.totalCobrado, ticketActivo.id)

    const ticketCobrado = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketActivo.id)

    return res.json({
      ok: true,
      accion: 'salida',
      ticket: ticketCobrado,
    })
  }

  // B. No está adentro -> Verificar si tiene MENSUALIDAD ACTIVA
  const mensualidadActiva = db
    .prepare(
      `
      SELECT id, propietario, fecha_inicio, fecha_fin 
      FROM mensualidades 
      WHERE placa = ? 
        AND estado = 'activa' 
        AND date(?) BETWEEN date(fecha_inicio) AND date(fecha_fin)
      LIMIT 1
    `
    )
    .get(entradaLimpia, hoy)

  if (mensualidadActiva) {
    return res.json({
      ok: true,
      accion: 'mensualidad',
      alerta: `MENSUALIDAD ACTIVA: ${mensualidadActiva.propietario} (vigente hasta ${mensualidadActiva.fecha_fin}). No requiere tiquete de cobro.`,
      mensualidad: mensualidadActiva,
    })
  }

  // C. Verificar si tuvo mensualidad vencida para avisar
  const mensualidadVencida = db
    .prepare(
      `
      SELECT id, propietario, fecha_fin 
      FROM mensualidades 
      WHERE placa = ? 
        AND (estado = 'vencida' OR date(fecha_fin) < date(?))
      ORDER BY fecha_fin DESC
      LIMIT 1
    `
    )
    .get(entradaLimpia, hoy)

  // D. Registrar ENTRADA (Por defecto 'hora' si presionó Enter/Lector, o 'hora'/'dia' si usó F2/F3)
  const modalidadFinal = modalidad_forzada === 'dia' ? 'dia' : 'hora'
  const casilleroLimpio = casillero ? String(casillero).trim().toUpperCase() : null
  const codigoQr = `TKT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
  const horaEntrada = new Date().toISOString()

  const info = db
    .prepare(
      `
      INSERT INTO tickets (codigo_qr, placa, casillero, hora_entrada, modalidad_cobro, estado, usuario_id)
      VALUES (?, ?, ?, ?, ?, 'en_parqueadero', ?)
    `
    )
    .run(codigoQr, entradaLimpia, casilleroLimpio, horaEntrada, modalidadFinal, usuario_id)

  const nuevoTicket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(info.lastInsertRowid)

  return res.status(201).json({
    ok: true,
    accion: 'entrada',
    alerta: mensualidadVencida
      ? `Atención: La mensualidad venció el ${mensualidadVencida.fecha_fin}. Se registró entrada por ${modalidadFinal.toUpperCase()}.`
      : null,
    ticket: nuevoTicket,
  })
}

// 6. Contabilidad diaria por fecha (horas, días y mensualidades)
export function obtenerContabilidadDiaria(req, res) {
  const hoyLocal = new Date().toLocaleDateString('en-CA') // Formato YYYY-MM-DD en hora local
  const fecha = req.query.fecha ? String(req.query.fecha).trim() : hoyLocal

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return res.status(400).json({ error: 'Formato de fecha inválido. Usa YYYY-MM-DD' })
  }

  if (fecha > hoyLocal) {
    return res.status(400).json({ error: 'No se puede consultar una fecha futura' })
  }

  // Recaudo de tickets pagados en esa fecha (hora y día)
  const resumenTickets = db
    .prepare(
      `
      SELECT 
        modalidad_cobro,
        COUNT(*) AS cantidad,
        COALESCE(SUM(total_cobrado), 0) AS total
      FROM tickets
      WHERE estado = 'pagado'
        AND date(hora_salida, 'localtime') = ?
      GROUP BY modalidad_cobro
    `
    )
    .all(fecha)

  let totalHoras = 0
  let cantidadHoras = 0
  let totalDias = 0
  let cantidadDias = 0

  for (const fila of resumenTickets) {
    if (fila.modalidad_cobro === 'hora') {
      totalHoras = fila.total
      cantidadHoras = fila.cantidad
    } else if (fila.modalidad_cobro === 'dia') {
      totalDias = fila.total
      cantidadDias = fila.cantidad
    }
  }

  // Recaudo de mensualidades registradas/pagadas en esa fecha
  const resumenMensualidades = db
    .prepare(
      `
      SELECT 
        COUNT(*) AS cantidad,
        COALESCE(SUM(valor_pagado), 0) AS total
      FROM mensualidades
      WHERE estado != 'cancelada'
        AND date(creado_en, 'localtime') = ?
    `
    )
    .get(fecha)

  const totalMensualidades = resumenMensualidades?.total ?? 0
  const cantidadMensualidades = resumenMensualidades?.cantidad ?? 0
  const granTotal = totalHoras + totalDias + totalMensualidades

  return res.json({
    ok: true,
    fecha,
    desglose: {
      horas: { cantidad: cantidadHoras, total: totalHoras },
      dias: { cantidad: cantidadDias, total: totalDias },
      mensualidades: { cantidad: cantidadMensualidades, total: totalMensualidades },
    },
    granTotal,
  })
}