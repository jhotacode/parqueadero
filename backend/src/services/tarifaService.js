import { db } from '../config/db.js'

export function obtenerTarifaVigente(modalidad) {
  const fila = db
    .prepare(
      `
      SELECT id, modalidad, valor, vigente_desde
      FROM tarifas
      WHERE modalidad = ?
        AND vigente_hasta IS NULL
      ORDER BY id DESC
      LIMIT 1
    `
    )
    .get(modalidad)

  if (fila) {
    return fila
  }

  const fallback = {
    hora: 1200,
    dia: 8000,
    mensualidad: 50000,
  }

  return {
    id: null,
    modalidad,
    valor: fallback[modalidad] ?? 0,
    vigente_desde: null,
  }
}

export function calcularCobroPorHoras(minutos, valorHora = 1200) {
  if (!Number.isFinite(minutos) || minutos <= 0) {
    return 0
  }
  const horas = Math.ceil(minutos / 60)
  return horas * valorHora
}

export function calcularCobro({ modalidad, minutos = 0 }) {
  const tarifa = obtenerTarifaVigente(modalidad)

  if (modalidad === 'hora') {
    const horasFacturadas = minutos > 0 ? Math.ceil(minutos / 60) : 0
    return {
      modalidad: 'hora',
      minutos,
      horasFacturadas,
      tarifaAplicada: tarifa.valor,
      totalCobrado: calcularCobroPorHoras(minutos, tarifa.valor),
    }
  }

  if (modalidad === 'dia') {
    return {
      modalidad: 'dia',
      minutos,
      horasFacturadas: null,
      tarifaAplicada: tarifa.valor,
      totalCobrado: tarifa.valor,
    }
  }

  if (modalidad === 'mensualidad') {
    return {
      modalidad: 'mensualidad',
      minutos,
      horasFacturadas: null,
      tarifaAplicada: tarifa.valor,
      totalCobrado: tarifa.valor,
    }
  }

  throw new Error('Modalidad de cobro no válida. Usa: hora, dia o mensualidad.')
}