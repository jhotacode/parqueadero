import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const dataDir = path.resolve(__dirname, '../../data')
fs.mkdirSync(dataDir, { recursive: true })

const dbPath = path.join(dataDir, 'parqueadero.db')
export const db = new Database(dbPath)

db.pragma('foreign_keys = ON')

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      usuario TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      rol TEXT NOT NULL CHECK (rol IN ('admin', 'operador')),
      activo INTEGER NOT NULL DEFAULT 1,
      creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tarifas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      modalidad TEXT NOT NULL CHECK (modalidad IN ('hora', 'dia', 'mensualidad')),
      valor INTEGER NOT NULL CHECK (valor >= 0),
      vigente_desde TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      vigente_hasta TEXT
    );

    CREATE TABLE IF NOT EXISTS mensualidades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      placa TEXT NOT NULL,
      propietario TEXT NOT NULL,
      telefono TEXT,
      fecha_inicio TEXT NOT NULL,
      fecha_fin TEXT NOT NULL,
      valor_pagado INTEGER NOT NULL CHECK (valor_pagado >= 0),
      estado TEXT NOT NULL CHECK (estado IN ('activa', 'vencida', 'cancelada')),
      creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo_qr TEXT NOT NULL UNIQUE,
      placa TEXT NOT NULL,
      hora_entrada TEXT NOT NULL,
      hora_salida TEXT,
      modalidad_cobro TEXT NOT NULL CHECK (modalidad_cobro IN ('hora', 'dia', 'mensualidad')),
      minutos_totales INTEGER,
      tarifa_aplicada INTEGER NOT NULL DEFAULT 0,
      total_cobrado INTEGER NOT NULL DEFAULT 0,
      estado TEXT NOT NULL CHECK (estado IN ('en_parqueadero', 'pagado', 'anulado')),
      usuario_id INTEGER,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    );
    
    CREATE INDEX IF NOT EXISTS idx_mensualidades_placa ON mensualidades(placa);
  `)

  // Agregar columna casillero si aún no existe en la base de datos
  try {
    db.exec(`ALTER TABLE tickets ADD COLUMN casillero TEXT;`)
  } catch {
    // La columna ya existe
  }

  const countTarifas = db.prepare('SELECT COUNT(*) AS total FROM tarifas').get()

  if (countTarifas.total === 0) {
    const insertTarifa = db.prepare(`
      INSERT INTO tarifas (modalidad, valor, vigente_desde)
      VALUES (@modalidad, @valor, datetime('now'))
    `)

    const seedTarifas = db.transaction((items) => {
      for (const item of items) {
        insertTarifa.run(item)
      }
    })

    seedTarifas([
      { modalidad: 'hora', valor: 1200 },
      { modalidad: 'dia', valor: 8000 },
      { modalidad: 'mensualidad', valor: 50000 },
    ])
  }
}