import { Router } from 'express'
import {
  listarTickets,
  registrarEntrada,
  registrarSalida,
  anularTicket,
  procesarMovimiento,
  obtenerContabilidadDiaria,
} from '../controllers/ticketController.js'

const router = Router()

router.get('/', listarTickets)
router.get('/contabilidad', obtenerContabilidadDiaria)
router.post('/entrada', registrarEntrada)
router.post('/salida', registrarSalida)
router.post('/movimiento', procesarMovimiento)
router.patch('/:id/anular', anularTicket)

export default router