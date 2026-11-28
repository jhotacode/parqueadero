import { useEffect, useState } from 'react'

const API_URL = 'http://localhost:3001/api'

function capitalizarNombre(texto) {
  return String(texto || '')
    .toLowerCase()
    .split(' ')
    .map((palabra) => (palabra ? palabra.charAt(0).toUpperCase() + palabra.slice(1) : ''))
    .join(' ')
}

function sumarUnMesExacto(fechaStr) {
  if (!fechaStr) return ''
  const [anio, mes, dia] = fechaStr.split('-').map(Number)
  const ultimoDiaMesSiguiente = new Date(anio, mes + 1, 0).getDate()
  const diaFinal = Math.min(dia, ultimoDiaMesSiguiente)

  const fechaDestino = new Date(anio, mes, diaFinal)
  const y = fechaDestino.getFullYear()
  const m = String(fechaDestino.getMonth() + 1).padStart(2, '0')
  const d = String(fechaDestino.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function MensualidadesPanel({ onNotificar }) {
  const [mensualidades, setMensualidades] = useState([])
  const [filtro, setFiltro] = useState('')
  const [cargando, setCargando] = useState(false)

  const hoy = new Date().toISOString().slice(0, 10)
  const unMesDespues = sumarUnMesExacto(hoy)

  const [placa, setPlaca] = useState('')
  const [propietario, setPropietario] = useState('')
  const [telefono, setTelefono] = useState('')
  const [fechaInicio, setFechaInicio] = useState(hoy)
  const [fechaFin, setFechaFin] = useState(unMesDespues)
  const [valorPagado, setValorPagado] = useState('50000')

  const cargarMensualidades = async () => {
    try {
      const resp = await fetch(`${API_URL}/mensualidades`)
      const data = await resp.json()
      if (data.ok) {
        setMensualidades(data.mensualidades)
      }
    } catch {
      onNotificar({ tipo: 'error', texto: 'Error al cargar la lista de mensualidades.' })
    }
  }

  useEffect(() => {
    cargarMensualidades()
  }, [])

  const manejarCambioInicio = (nuevaInicio) => {
    setFechaInicio(nuevaInicio)
    if (nuevaInicio) {
      setFechaFin(sumarUnMesExacto(nuevaInicio))
    }
  }

  const registrarMensualidad = async (e) => {
    e.preventDefault()
    if (!placa.trim() || !propietario.trim()) return

    setCargando(true)
    try {
      const resp = await fetch(`${API_URL}/mensualidades`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          placa: placa.trim().toUpperCase(),
          propietario: capitalizarNombre(propietario.trim()),
          telefono: telefono.trim() || null,
          fecha_inicio: fechaInicio,
          fecha_fin: fechaFin,
          valor_pagado: Number(valorPagado) || 50000,
        }),
      })

      const data = await resp.json()
      if (!resp.ok) {
        onNotificar({ tipo: 'error', texto: data.error || 'No se pudo registrar la mensualidad' })
        return
      }

      onNotificar({
        tipo: 'info',
        texto: `Mensualidad registrada para ${placa.toUpperCase()} (${capitalizarNombre(propietario)}).`,
      })
      setPlaca('')
      setPropietario('')
      setTelefono('')
      cargarMensualidades()
    } catch {
      onNotificar({ tipo: 'error', texto: 'Error de conexión al guardar mensualidad.' })
    } finally {
      setCargando(false)
    }
  }

  const registrarPagoRenovacion = async (item) => {
    const monto = Number(item.valor_pagado) || 50000
    const confirmar = window.confirm(
      `¿Confirmas el pago de $${monto.toLocaleString('es-CO')} para renovar 1 mes la mensualidad de ${item.placa} (${capitalizarNombre(item.propietario)})?`
    )
    if (!confirmar) return

    try {
      const resp = await fetch(`${API_URL}/mensualidades/${item.id}/renovar`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ valor_pagado: monto }),
      })
      const data = await resp.json()
      if (!resp.ok) {
        onNotificar({ tipo: 'error', texto: data.error || 'No se pudo registrar el pago.' })
        return
      }
      onNotificar({
        tipo: 'info',
        texto: `Pago registrado para ${item.placa}. Nueva vigencia hasta ${data.mensualidad.fecha_fin}.`,
      })
      cargarMensualidades()
    } catch {
      onNotificar({ tipo: 'error', texto: 'Error de conexión al registrar el pago.' })
    }
  }

  const cancelarSuscripcion = async (item) => {
    if (!window.confirm(`¿Deseas cancelar la mensualidad de la placa ${item.placa}?`)) return

    try {
      const resp = await fetch(`${API_URL}/mensualidades/${item.id}/cancelar`, {
        method: 'PATCH',
      })
      const data = await resp.json()
      if (!resp.ok) {
        onNotificar({ tipo: 'error', texto: data.error || 'Error al cancelar mensualidad' })
        return
      }
      onNotificar({ tipo: 'warning', texto: `Mensualidad de ${item.placa} cancelada.` })
      cargarMensualidades()
    } catch {
      onNotificar({ tipo: 'error', texto: 'Error de red al cancelar mensualidad.' })
    }
  }

  const calcularSaldoDias = (m) => {
    if (m.estado === 'cancelada') {
      return { texto: 'Cancelada', clase: 'dias-neutro' }
    }

    const hoyDate = new Date(`${hoy}T00:00:00`)
    const finDate = new Date(`${m.fecha_fin}T00:00:00`)
    const diffDias = Math.round((finDate - hoyDate) / (1000 * 60 * 60 * 24))

    if (diffDias > 0) {
      return {
        texto: `Quedan ${diffDias} ${diffDias === 1 ? 'día' : 'días'}`,
        clase: 'dias-verde',
      }
    }
    if (diffDias === 0) {
      return {
        texto: 'Vence hoy',
        clase: 'dias-verde',
      }
    }
    const atraso = Math.abs(diffDias)
    return {
      texto: `${atraso} ${atraso === 1 ? 'día' : 'días'} atrasado`,
      clase: 'dias-rojo',
    }
  }

  const determinarEstadoVisual = (m) => {
    if (m.estado === 'cancelada') return { texto: 'CANCELADA', clase: 'estado-cancelada' }
    if (m.estado === 'vencida' || m.fecha_fin < hoy) {
      return { texto: 'VENCIDA', clase: 'estado-vencida' }
    }
    return { texto: 'ACTIVA', clase: 'estado-activa' }
  }

  const listaFiltrada = mensualidades.filter((m) => {
    const q = filtro.trim().toUpperCase()
    if (!q) return true
    return (
      m.placa.toUpperCase().includes(q) ||
      m.propietario.toUpperCase().includes(q)
    )
  })

  return (
    <div className="mensualidades-layout">
      {/* Formulario de Registro */}
      <section className="card">
        <div className="card-header">
          <h2>Registrar Nueva Mensualidad</h2>
          <span className="badge-step badge-in">Suscripción</span>
        </div>

        <form onSubmit={registrarMensualidad} className="form-mensualidad-grid">
          <div className="field">
            <label>Placa (Max 6) *</label>
            <input
              type="text"
              className="input-placa"
              placeholder="ABC123"
              value={placa}
              onChange={(e) =>
                setPlaca(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6))
              }
              maxLength={6}
              required
            />
          </div>

          <div className="field">
            <label>Nombre del Propietario *</label>
            <input
              type="text"
              className="input-std"
              placeholder="Ej: Carlos Pérez"
              value={propietario}
              onChange={(e) => setPropietario(capitalizarNombre(e.target.value))}
              required
            />
          </div>

          <div className="field">
            <label>Teléfono</label>
            <input
              type="text"
              className="input-std"
              placeholder="Ej: 3101234567"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
            />
          </div>

          <div className="field">
            <label>Fecha Inicio *</label>
            <input
              type="date"
              className="input-std"
              value={fechaInicio}
              onChange={(e) => manejarCambioInicio(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label>Fecha Vencimiento *</label>
            <input
              type="date"
              className="input-std"
              value={fechaFin}
              onChange={(e) => setFechaFin(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label>Valor Pagado ($) *</label>
            <input
              type="number"
              className="input-std"
              min="0"
              step="500"
              value={valorPagado}
              onChange={(e) => setValorPagado(e.target.value)}
              required
            />
          </div>

          <div className="form-mensualidad-accion">
            <button type="submit" className="btn btn-primary" disabled={cargando}>
              Guardar Mensualidad
            </button>
          </div>
        </form>
      </section>

      {/* Listado y Buscador */}
      <section className="card">
        <div className="card-header header-con-buscador">
          <h2>Clientes con Mensualidad ({listaFiltrada.length})</h2>
          <input
            type="text"
            className="input-buscador"
            placeholder="Buscar por placa o nombre..."
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
          />
        </div>

        {listaFiltrada.length === 0 ? (
          <div className="estado-vacio">
            No se encontraron mensualidades registradas.
          </div>
        ) : (
          <div className="tabla-wrapper">
            <table className="tabla-tickets">
              <thead>
                <tr>
                  <th>Placa</th>
                  <th>Propietario</th>
                  <th>Teléfono</th>
                  <th>Vigencia</th>
                  <th>Días / Atraso</th>
                  <th>Valor</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {listaFiltrada.map((m) => {
                  const est = determinarEstadoVisual(m)
                  const saldo = calcularSaldoDias(m)
                  const estaVencida = est.texto === 'VENCIDA'

                  return (
                    <tr key={m.id}>
                      <td><span className="placa-badge">{m.placa}</span></td>
                      <td><strong>{capitalizarNombre(m.propietario)}</strong></td>
                      <td>{m.telefono || '-'}</td>
                      <td>{m.fecha_inicio} al <strong>{m.fecha_fin}</strong></td>
                      <td>
                        <span className={`badge-dias ${saldo.clase}`}>
                          {saldo.texto}
                        </span>
                      </td>
                      <td>${Number(m.valor_pagado).toLocaleString('es-CO')}</td>
                      <td>
                        <span className={`pill-estado ${est.clase}`}>{est.texto}</span>
                      </td>
                      <td className="acciones-celda">
                        {est.texto !== 'CANCELADA' ? (
                          <>
                            <button
                              type="button"
                              className={`btn-sm ${estaVencida ? 'btn-pagar-urgente' : 'btn-pagado'}`}
                              onClick={() => registrarPagoRenovacion(m)}
                            >
                              {estaVencida ? 'Pagar (+1 mes)' : 'Renovar (+1 mes)'}
                            </button>
                            <button
                              type="button"
                              className="btn-sm btn-danger-outline"
                              onClick={() => cancelarSuscripcion(m)}
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <span className="texto-inactivo">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}