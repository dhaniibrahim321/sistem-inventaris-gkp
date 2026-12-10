require('dotenv').config()
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const routes = require('./routes')
const { apiLimiter } = require('./middleware/rateLimiter')
const { notFound, errorHandler } = require('./middleware/errorHandler')

const app = express()

const isProduction = process.env.NODE_ENV === 'production'
const rawCorsOrigin = String(process.env.CORS_ORIGIN || '').trim()
const allowedOrigins = rawCorsOrigin
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true)
    if (allowedOrigins.includes('*')) {
      return isProduction ? callback(null, false) : callback(null, true)
    }
    if (allowedOrigins.length === 0) {
      return isProduction ? callback(null, false) : callback(null, true)
    }
    return callback(null, allowedOrigins.includes(origin))
  },
}

const largeJsonParser = express.json({ limit: '15mb' })
const defaultJsonParser = express.json({ limit: '1mb' })

const trustProxyHops = Number(process.env.TRUST_PROXY ?? 1)
app.set('trust proxy', Number.isInteger(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1)
app.use(helmet())
app.use(cors(corsOptions))
app.use('/api', apiLimiter)
app.use(
  [
    '/api/barang',
    '/api/barang-masuk/import',
    '/api/penjualan/import',
    '/api/pergerakan/import',
    '/api/transfer/import',
    '/api/retur/import',
  ],
  largeJsonParser
)
app.use(defaultJsonParser)

app.use('/api', routes)
app.use(notFound)
app.use(errorHandler)

module.exports = app
