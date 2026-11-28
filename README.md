# Parqueadero

Sistema de gestión para parqueaderos. Registra entradas y salidas de vehículos, cobra por hora, día o mensualidad, gestiona abonados y lleva contabilidad diaria.

## Funcionalidades

- **Tickets**: registro de entrada y salida de vehículos, anulación, impresión con código QR
- **Cobros**: tarifa por hora (redondeo al alza), tarifa diaria y mensualidad; tarifas configurables con historial de vigencia
- **Mensualidades**: alta, renovación y cancelación de clientes abonados
- **Contabilidad**: resumen diario de ingresos por modalidad
- **Autenticación**: login con usuario operador

## Tecnología

| Capa | Stack |
|---|---|
| Backend | Node.js, Express 5, SQLite (better-sqlite3) |
| Frontend | React 19, Vite 8 |
| Otros | qrcode.react (generación de QR en tiquetes) |

## Estructura

```
parqueadero/
  backend/
    src/
      app.js                  # Servidor Express y rutas
      config/db.js            # Conexión SQLite y migraciones
      controllers/            # auth, tickets, mensualidades
      services/tarifaService  # Lógica de tarifas y cobros
  frontend/
    src/
      App.jsx
      components/
        TicketPrint.jsx        # Impresión de tiquetes con QR
        MensualidadesPanel.jsx # Gestión de abonados
        ContabilidadPanel.jsx  # Reportes de caja
```

## Levantar en local

**Backend** (puerto 3001):
```bash
cd backend
npm install
node src/app.js
```

**Frontend** (puerto 5173):
```bash
cd frontend
npm install
npm run dev
```

## API principal

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/login` | Autenticación |
| POST | `/api/tickets/entrada` | Registrar entrada |
| POST | `/api/tickets/salida` | Registrar salida y cobrar |
| PATCH | `/api/tickets/:id/anular` | Anular ticket |
| GET | `/api/tickets/contabilidad` | Resumen diario |
| GET | `/api/mensualidades` | Listar abonados |
| POST | `/api/mensualidades` | Crear abonado |
| PATCH | `/api/mensualidades/:id/renovar` | Renovar mensualidad |
| POST | `/api/cobros/simular` | Simular cobro sin registrar |
