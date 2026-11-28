import { useEffect, useState } from 'react'

const API_URL = 'http://localhost:3001/api'

export function ContabilidadPanel({ onNotificar }) {
  // Fecha local en formato YYYY-MM-DD
  const hoy = new Date().toLocaleDateString('en-CA')

  const [fecha, setFecha] = useState(hoy)
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(false)

  const consultarContabilidad = async (fechaSeleccionada) => {
    if (!fechaSeleccionada || fechaSeleccionada > hoy) return

    setCargando(true)
    try {
      const resp = await fetch(`${API_URL}/tickets/contabilidad?fecha=${fechaSeleccionada}`)
      const data = await resp.json()

      if (!resp.ok) {
        onNotificar?.({ tipo: 'error', texto: data.error || 'Error al consultar la contabilidad' })
        return
      }

      setDatos(data)
    } catch {
      onNotificar?.({ tipo: 'error', texto: 'No se pudo conectar con el servidor backend.' })
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    consultarContabilidad(fecha)
  }, [fecha])

  const formatearMoneda = (valor) => `$${Number(valor || 0).toLocaleString('es-CO')}`

  return (
    <div className="contabilidad-wrapper">
      <section className="card no-print">
        <div className="card-header">
          <div>
            <h2>Contabilidad Diaria y Cierre de Caja</h2>
            <p className="subtitulo-pos">
              Seleccione una fecha hasta hoy para consultar el recaudo e imprimir el resumen.
            </p>
          </div>

          <div className="contabilidad-controles">
            <label htmlFor="fecha-contabilidad" className="label-fecha">
              Fecha:
            </label>
            <input
              id="fecha-contabilidad"
              type="date"
              className="input-fecha-contabilidad"
              value={fecha}
              max={hoy}
              onChange={(e) => {
                const nuevaFecha = e.target.value
                if (nuevaFecha <= hoy) {
                  setFecha(nuevaFecha)
                }
              }}
            />
            <button
              type="button"
              className="btn btn-primary"
              disabled={!datos || cargando}
              onClick={() => window.print()}
            >
              Imprimir Ticket
            </button>
          </div>
        </div>

        {cargando ? (
          <div className="estado-vacio">Cargando resumen del día...</div>
        ) : datos ? (
          <>
            <div className="grid-contabilidad">
              <div className="caja-metrica">
                <span className="metrica-titulo">POR HORAS ({datos.desglose.horas.cantidad})</span>
                <strong className="metrica-valor">
                  {formatearMoneda(datos.desglose.horas.total)}
                </strong>
              </div>

              <div className="caja-metrica">
                <span className="metrica-titulo">POR DÍA ({datos.desglose.dias.cantidad})</span>
                <strong className="metrica-valor">
                  {formatearMoneda(datos.desglose.dias.total)}
                </strong>
              </div>

              <div className="caja-metrica">
                <span className="metrica-titulo">
                  MENSUALIDADES ({datos.desglose.mensualidades.cantidad})
                </span>
                <strong className="metrica-valor">
                  {formatearMoneda(datos.desglose.mensualidades.total)}
                </strong>
              </div>
            </div>

            <div className="caja-total-general">
              <span>TOTAL RECAUDADO ({datos.fecha})</span>
              <strong>{formatearMoneda(datos.granTotal)}</strong>
            </div>
          </>
        ) : null}
      </section>

      {/* Tirilla térmica oculta en pantalla y visible al imprimir */}
      {datos && (
        <div id="zona-impresion" className="tirilla tirilla-contabilidad-solo-print">
          <div className="tirilla-header">
            <strong>PARQUEADERO DE MOTOS</strong>
            <p>CIERRE DE CAJA DIARIO</p>
          </div>

          <hr />

          <div className="tirilla-datos">
            <p>
              <strong>Fecha reporte:</strong> {datos.fecha}
            </p>
            <p>
              <strong>Impreso:</strong>{' '}
              {new Date().toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}
            </p>
          </div>

          <hr />

          <div className="tirilla-datos">
            <p>
              <strong>Por Horas ({datos.desglose.horas.cantidad}):</strong>{' '}
              {formatearMoneda(datos.desglose.horas.total)}
            </p>
            <p>
              <strong>Por Día ({datos.desglose.dias.cantidad}):</strong>{' '}
              {formatearMoneda(datos.desglose.dias.total)}
            </p>
            <p>
              <strong>Mensualidades ({datos.desglose.mensualidades.cantidad}):</strong>{' '}
              {formatearMoneda(datos.desglose.mensualidades.total)}
            </p>
          </div>

          <hr />

          <p className="tirilla-total">
            <strong>TOTAL CAJA:</strong> {formatearMoneda(datos.granTotal)}
          </p>

          <p className="tirilla-footer">Fin del reporte diario</p>
        </div>
      )}
    </div>
  )
}