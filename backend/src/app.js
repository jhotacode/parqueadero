import cors from 'cors'
import express from 'express'
import { initDatabase } from './config/db.js'
import { calcularCobro, obtenerTarifaVigente } from './services/tarifaService.js'
import { ensureDefaultUser, login } from './controllers/authController.js'
import {
  listarMensualidades,
  crearMensualidad,
  cancelarMensualidad,
  renovarMensualidad,
} from './controllers/mensualidadController.js'
import {
  listarTickets,
  registrarEntrada,
  registrarSalida,
  anularTicket,
  procesarMovimiento,
  obtenerContabilidadDiaria,
} from './controllers/ticketController.js'

initDatabase()
ensureDefaultUser()

const app = express()
const PORT = process.env.PORT || 3001

app.use(cors())
app.use(express.json())

// Autenticación y estado
app.post('/api/auth/login', login)

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    servicio: 'parqueadero-backend',
    tarifasActivas: {
      hora: obtenerTarifaVigente('hora'),
      dia: obtenerTarifaVigente('dia'),
      mensualidad: obtenerTarifaVigente('mensualidad'),
    },
  })
})

app.post('/api/cobros/simular', (req, res) => {
  try {
    const { modalidad = 'hora', minutos = 0 } = req.body ?? {}
    const resultado = calcularCobro({
      modalidad,
      minutos: Number(minutos),
    })
    res.json(resultado)
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Solicitud inválida',
    })
  }
})

// Rutas de Mensualidades
app.get('/api/mensualidades', listarMensualidades)
app.post('/api/mensualidades', crearMensualidad)
app.patch('/api/mensualidades/:id/renovar', renovarMensualidad)
app.patch('/api/mensualidades/:id/cancelar', cancelarMensualidad)

// Rutas de Tickets y Contabilidad
app.get('/api/tickets', listarTickets)
app.get('/api/tickets/contabilidad', obtenerContabilidadDiaria)
app.post('/api/tickets/entrada', registrarEntrada)
app.post('/api/tickets/salida', registrarSalida)
app.post('/api/tickets/movimiento', procesarMovimiento)
app.patch('/api/tickets/:id/anular', anularTicket)

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`)
})