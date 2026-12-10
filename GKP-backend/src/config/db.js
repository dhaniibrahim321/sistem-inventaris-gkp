require('dotenv').config()
const mysql = require('mysql2/promise')

const useSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true'

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'Sistem_Inventaris_GKP',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  ...(useSsl
    ? {
        ssl: {
          rejectUnauthorized:
            String(process.env.DB_SSL_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false',
        },
      }
    : {}),
})

module.exports = pool
