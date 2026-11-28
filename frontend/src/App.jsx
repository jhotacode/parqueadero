import { useEffect, useRef, useState } from 'react'
import { TicketPrint } from './components/TicketPrint'
import { MensualidadesPanel } from './components/MensualidadesPanel'
import './App.css'
import { ContabilidadPanel } from './components/ContabilidadPanel'

const API_URL = 'http://localhost:3001/api'

function App() {
  const [vistaActiva, setVistaActiva] = useState('caja') // 'caja' | 'mensualidades'
  const [placaInput, setPlacaInput] = useState('')
  const [ticketsActivos, setTicketsActivos] = useState([])
  const [ticketParaImprimir, setTicketParaImprimir] = useState(null)
  const [alerta, setAlerta] = useState(null)
  const [cargando, setCargando] = useState(false)

  // Modal para pedir número de casillero al entrar por hora o día
  const [modalCasillero, setModalCasillero] = useState(null) // { placa, modalidad }
  const [casilleroInput, setCasilleroInput] = useState('')

  // Modal de pre-liquidación antes de confirmar el cobro
  const [cobroPendiente, setCobroPendiente] = useState(null)

  const inputRef = useRef(null)
  const casilleroRef = useRef(null)
  const btnConfirmarCobroRef = useRef(null)

  const enfocarInput = () => {
    setTimeout(() => {
      inputRef.current?.focus()
    }, 50)
  }

  const cargarTicketsActivos = async () => {
    try {
      const resp = await fetch(`${API_URL}/tickets?estado=en_parqueadero`)
      const data = await resp.json()
      if (data.ok) {
        setTicketsActivos(data.tickets)
      }
    } catch {
      setAlerta({ tipo: 'error', texto: 'No se pudo conectar con el servidor backend.' })
    }
  }

  useEffect(() => {
    cargarTicketsActivos()
    if (vistaActiva === 'caja') {
      enfocarInput()
    }
  }, [vistaActiva])

  useEffect(() => {
    if (modalCasillero) {
      setTimeout(() => {
        casilleroRef.current?.focus()
      }, 50)
    }
  }, [modalCasillero])

  useEffect(() => {
    if (cobroPendiente) {
      setTimeout(() => {
        btnConfirmarCobroRef.current?.focus()
      }, 50)
    }
  }, [cobroPendiente])

  const abrirSolicitudCasillero = (modalidad) => {
    const placa = placaInput.trim().toUpperCase()
    if (!placa || cargando) return
    setCasilleroInput('')
    setModalCasillero({ placa, modalidad })
  }

  const ejecutarMovimiento = async (
    valorManual = null,
    modalidadForzada = null,
    casilleroValor = null,
    confirmarSalida = false
  ) => {
    const codigo = String(valorManual ?? placaInput).trim().toUpperCase()
    if (!codigo || cargando) return

    setCargando(true)
    setAlerta(null)

    try {
      const resp = await fetch(`${API_URL}/tickets/movimiento`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo,
          modalidad_forzada: modalidadForzada,
          casillero: casilleroValor ? String(casilleroValor).trim().toUpperCase() : null,
          confirmar: confirmarSalida,
        }),
      })

      const textoCrudo = await resp.text()
      let data = {}
      try {
        data = JSON.parse(textoCrudo)
      } catch {
        setAlerta({
          tipo: 'error',
          texto: `El servidor respondió con error HTTP ${resp.status}.`,
        })
        return
      }

      if (!resp.ok) {
        setAlerta({ tipo: 'error', texto: data.error || `Error HTTP ${resp.status}` })
        setPlacaInput('')
        enfocarInput()
        return
      }

      // Si requiere confirmación antes de cobrar y sumar a caja
      if (data.accion === 'confirmar_salida') {
        setCobroPendiente(data.preliquidacion)
        return
      }

      setPlacaInput('')
      setCobroPendiente(null)

      if (data.accion === 'mensualidad') {
        setAlerta({ tipo: 'info', texto: data.alerta })
        enfocarInput()
        return
      }

      if (data.alerta) {
        setAlerta({ tipo: 'warning', texto: data.alerta })
      }

      setTicketParaImprimir(data.ticket)
      cargarTicketsActivos()
    } catch (err) {
      setAlerta({
        tipo: 'error',
        texto: `Fallo de red: ${err instanceof Error ? err.message : 'Sin respuesta del servidor'}`,
      })
    } finally {
      setCargando(false)
    }
  }

  const confirmarEntradaConCasillero = (e) => {
    e.preventDefault()
    if (!modalCasillero) return
    const { placa, modalidad } = modalCasillero
    const casillero = casilleroInput.trim()
    setModalCasillero(null)
    setCasilleroInput('')
    ejecutarMovimiento(placa, modalidad, casillero, false)
  }

  const cancelarCobroPendiente = () => {
    setCobroPendiente(null)
    setPlacaInput('')
    enfocarInput()
  }

  // Atajos globales: solo activos cuando estamos en la pestaña 'caja'
  useEffect(() => {
    const manejarTeclas = (e) => {
      if (vistaActiva !== 'caja') return

      if (cobroPendiente) {
        if (e.key === 'Escape') {
          e.preventDefault()
          cancelarCobroPendiente()
        }
        return
      }

      if (modalCasillero) {
        if (e.key === 'Escape') {
          e.preventDefault()
          setModalCasillero(null)
          enfocarInput()
        }
        return
      }

      if (ticketParaImprimir) {
        if (e.key === 'Escape') {
          e.preventDefault()
          setTicketParaImprimir(null)
          enfocarInput()
        }
        return
      }

      if (e.key === 'F2') {
        e.preventDefault()
        abrirSolicitudCasillero('hora')
      } else if (e.key === 'F3') {
        e.preventDefault()
        abrirSolicitudCasillero('dia')
      }
    }

    window.addEventListener('keydown', manejarTeclas)
    return () => window.removeEventListener('keydown', manejarTeclas)
  })

  const cerrarModal = () => {
    setTicketParaImprimir(null)
    enfocarInput()
  }

  return (
    <div className="layout">
      <header className="topbar no-print">
        <div className="brand">
          <div className="brand-icon">M</div>
          <h1>Control de Parqueadero de Motos</h1>
        </div>

        <nav className="nav-tabs">
          <button
            type="button"
            className={`nav-tab ${vistaActiva === 'caja' ? 'activa' : ''}`}
            onClick={() => {
              setAlerta(null)
              setVistaActiva('caja')
            }}
          >
            Caja Rápida
          </button>
          <button
            type="button"
            className={`nav-tab ${vistaActiva === 'mensualidades' ? 'activa' : ''}`}
            onClick={() => {
              setAlerta(null)
              setVistaActiva('mensualidades')
            }}
          >
            Mensualidades
          </button>
          <button
            type="button"
            className={`nav-tab ${vistaActiva === 'contabilidad' ? 'activa' : ''}`}
            onClick={() => {
              setAlerta(null)
              setVistaActiva('contabilidad')
            }}
          >
            Contabilidad Diaria
          </button>
        </nav>



        <div className="topbar-stats">
          <div className="stat-pill">
            <span className="stat-dot"></span>
            <span>Motos adentro: <strong>{ticketsActivos.length}</strong></span>
          </div>
        </div>
      </header>

      <main className="main-content no-print">
        {alerta && (
          <div className={`alerta alerta-${alerta.tipo}`}>
            <span>{alerta.texto}</span>
            <button type="button" onClick={() => { setAlerta(null); if (vistaActiva === 'caja') enfocarInput(); }}>✕</button>
          </div>
        )}

        {vistaActiva === 'caja' && (
          <>
            {/* Panel Único de Entrada / Salida / Escáner */}
            <section className="card card-pos">
              <div className="card-header">
                <div>
                  <h2>Registro Rápido (Entrada / Salida / Lector)</h2>
                  <p className="subtitulo-pos">
                    Escriba la placa o pase el código por el lector. Si la moto ya está adentro, se mostrará el valor antes de cobrar.
                  </p>
                </div>
                <span className="badge-step badge-in">Caja Activa</span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  ejecutarMovimiento(null, null, null, false)
                }}
                className="pos-form"
              >
                <input
                  ref={inputRef}
                  type="text"
                  className="input-placa-gigante"
                  placeholder="PLACA (MAX 6)..."
                  value={placaInput}
                  onChange={(e) =>
                    setPlacaInput(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6))
                  }
                  maxLength={6}
                  autoFocus
                />

                <div className="pos-botones">
                  <button
                    type="button"
                    className="btn btn-primary btn-atajo"
                    disabled={cargando || !placaInput.trim()}
                    onClick={() => abrirSolicitudCasillero('hora')}
                  >
                    <span className="kbd-tag">F2</span> Entrada Por Hora ($1.200)
                  </button>

                  <button
                    type="button"
                    className="btn btn-indigo btn-atajo"
                    disabled={cargando || !placaInput.trim()}
                    onClick={() => abrirSolicitudCasillero('dia')}
                  >
                    <span className="kbd-tag">F3</span> Entrada Por Día ($8.000)
                  </button>

                  <button
                    type="submit"
                    className="btn btn-success btn-atajo"
                    disabled={cargando || !placaInput.trim()}
                  >
                    <span className="kbd-tag">ENTER</span> Procesar / Cobrar Salida
                  </button>
                </div>
              </form>
            </section>

            {/* Tabla de motos activas */}
            <section className="card">
              <div className="card-header header-motos-activas">
                <div>
                  <h2>Motos Actualmente en el Parqueadero</h2>
                  <p className="subtitulo-pos">Listado en tiempo real de vehículos estacionados</p>
                </div>
                <div className="contador-motos-destacado">
                  <span className="contador-numero">{ticketsActivos.length}</span>
                  <span className="contador-texto">
                    {ticketsActivos.length === 1 ? 'MOTO ADENTRO' : 'MOTOS ADENTRO'}
                  </span>
                </div>
              </div>

              {ticketsActivos.length === 0 ? (
                <div className="estado-vacio">
                  No hay motos estacionadas en este momento.
                </div>
              ) : (
                <div className="tabla-wrapper">
                  <table className="tabla-tickets">
                    <thead>
                      <tr>
                        <th>Placa</th>
                        <th>Ticket</th>
                        <th>Modalidad</th>
                        <th>Casillero</th>
                        <th>Hora Entrada</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ticketsActivos.map((t) => (
                        <tr key={t.id}>
                          <td><span className="placa-badge">{t.placa}</span></td>
                          <td><span className="codigo-chip">{t.codigo_qr}</span></td>
                          <td><span className="modalidad-tag">{t.modalidad_cobro.toUpperCase()}</span></td>
                          <td>
                            {t.casillero ? (
                              <span className="casillero-badge">{t.casillero}</span>
                            ) : (
                              <span className="texto-inactivo">—</span>
                            )}
                          </td>
                          <td>
                            {new Date(t.hora_entrada).toLocaleTimeString('es-CO', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="acciones-celda">
                            <button
                              type="button"
                              className="btn-sm btn-outline"
                              onClick={() => setTicketParaImprimir(t)}
                            >
                              Reimprimir
                            </button>
                            <button
                              type="button"
                              className="btn-sm btn-cobrar"
                              onClick={() => ejecutarMovimiento(t.placa, null, null, false)}
                            >
                              Cobrar Salida
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {vistaActiva === 'mensualidades' && (
          <MensualidadesPanel onNotificar={setAlerta} />
        )}

        {vistaActiva === 'contabilidad' && (
          <ContabilidadPanel onNotificar={setAlerta} />
        )}
      </main>

      {/* Modal emergente para pedir número de casillero */}
      {modalCasillero && (
        <div className="ticket-modal-overlay no-print">
          <div className="casillero-modal-card">
            <h3>Asignar Casillero de Cascos</h3>
            <p className="casillero-modal-sub">
              Placa: <strong>{modalCasillero.placa}</strong> • Modalidad:{' '}
              <strong>{modalCasillero.modalidad.toUpperCase()}</strong>
            </p>

            <form onSubmit={confirmarEntradaConCasillero}>
              <input
                ref={casilleroRef}
                type="text"
                className="input-casillero-modal"
                placeholder="Ej: 12 o A-4 (Opcional)"
                value={casilleroInput}
                onChange={(e) => setCasilleroInput(e.target.value.toUpperCase().slice(0, 15))}
              />

              <div className="casillero-modal-acciones">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setModalCasillero(null)
                    enfocarInput()
                  }}
                >
                  Cancelar (Esc)
                </button>
                <button type="submit" className="btn btn-primary">
                  Confirmar e Imprimir (Enter)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de confirmación de cobro antes de registrar en caja */}
      {cobroPendiente && (
        <div className="ticket-modal-overlay no-print">
          <div className="cobro-confirm-card">
            <span className="cobro-confirm-etiqueta">CONFIRMAR COBRO DE SALIDA</span>
            <div className="cobro-confirm-placa">{cobroPendiente.placa}</div>

            <div className="cobro-confirm-valor">
              ${Number(cobroPendiente.total_cobrado).toLocaleString('es-CO')}
            </div>

            <div className="cobro-confirm-detalles">
              <div>
                <span>Tiempo</span>
                <strong>{cobroPendiente.minutos_totales} min</strong>
              </div>
              <div>
                <span>Modalidad</span>
                <strong>{cobroPendiente.modalidad_cobro.toUpperCase()}</strong>
              </div>
              <div>
                <span>Casillero</span>
                <strong>{cobroPendiente.casillero || 'Ninguno'}</strong>
              </div>
            </div>

            <div className="cobro-confirm-acciones">
              <button
                type="button"
                className="btn btn-outline"
                onClick={cancelarCobroPendiente}
              >
                Cancelar (Esc)
              </button>
              <button
                ref={btnConfirmarCobroRef}
                type="button"
                className="btn btn-success"
                disabled={cargando}
                onClick={() => ejecutarMovimiento(cobroPendiente.placa, null, null, true)}
              >
                Confirmar Cobro (Enter)
              </button>
            </div>
          </div>
        </div>
      )}

      <TicketPrint
        ticket={ticketParaImprimir}
        onClose={cerrarModal}
      />
    </div>
  )
}

export default App