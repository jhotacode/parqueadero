import { QRCodeSVG } from 'qrcode.react'

export function TicketPrint({ ticket, onClose }) {
  if (!ticket) return null

  const esSalida = ticket.estado === 'pagado'

  const formatearFecha = (iso) => {
    if (!iso) return '-'
    return new Date(iso).toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    })
  }

  return (
    <div className="ticket-modal-overlay">
      <div className="ticket-modal-card">
        {/* Banner gigante de cobro en pantalla cuando es salida */}
        {esSalida && (
          <div className="cobro-destacado no-print">
            <span>TOTAL A COBRAR</span>
            <strong>${Number(ticket.total_cobrado).toLocaleString('es-CO')}</strong>
            <small>{ticket.minutos_totales} min • Tarifa {ticket.modalidad_cobro.toUpperCase()}</small>
          </div>
        )}

        {/* Área imprimible (formato tirilla térmica 58mm/80mm) */}
        <div id="zona-impresion" className="tirilla">
          <div className="tirilla-header">
            <strong>PARQUEADERO DE MOTOS</strong>
            <p>{esSalida ? 'COMPROBANTE DE PAGO' : 'TIQUETE DE INGRESO'}</p>
          </div>

          <hr />

          <div className="tirilla-placa">{ticket.placa}</div>

          <div className="tirilla-datos">
            <p>
              <strong>Ticket:</strong> {ticket.codigo_qr}
            </p>
            <p>
              <strong>Modalidad:</strong> {ticket.modalidad_cobro.toUpperCase()}
            </p>
            <p>
              <strong>Entrada:</strong> {formatearFecha(ticket.hora_entrada)}
            </p>

            {esSalida && (
              <>
                <p>
                  <strong>Salida:</strong> {formatearFecha(ticket.hora_salida)}
                </p>
                <p>
                  <strong>Tiempo:</strong> {ticket.minutos_totales} min
                </p>
                <p className="tirilla-total">
                  <strong>TOTAL PAGADO:</strong> $
                  {Number(ticket.total_cobrado).toLocaleString('es-CO')}
                </p>
              </>
            )}
          </div>

          {/* Cuadro de Casillero / Observaciones */}
          {!esSalida && (
            <div className="ticket-casillero-box">
              <span className="casillero-titulo">CASILLERO CASCOS:</span>
              {ticket.casillero ? (
                <strong className="casillero-valor">{ticket.casillero}</strong>
              ) : (
                <div className="casillero-linea"></div>
              )}
            </div>
          )}

          {!esSalida && (
            <div className="tirilla-qr">
              {/* Codificamos la placa para que al escanearla dispare el cobro automático */}
              <QRCodeSVG value={ticket.placa} size={135} />
              <small>Presente este código al retirar su moto</small>
            </div>
          )}

          <hr />
          <p className="tirilla-footer">¡Gracias por su visita!</p>
        </div>

        {/* Botones de acción (se ocultan al imprimir) */}
        <div className="ticket-acciones no-print">
          <button type="button" className="btn-imprimir" onClick={() => window.print()}>
            Imprimir (Enter)
          </button>
          <button type="button" className="btn-cerrar" onClick={onClose}>
            Cerrar (Esc)
          </button>
        </div>
      </div>
    </div>
  )
}