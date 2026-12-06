const app = require('./app')
const pool = require('./config/db')

const PORT = Number(process.env.PORT || 5000)

async function start() {
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET belum diset. Salin .env.example menjadi .env terlebih dahulu.')
    process.exit(1)
  }
  if (process.env.JWT_SECRET.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      console.error('JWT_SECRET minimal 32 karakter pada mode production.')
      process.exit(1)
    }
    console.warn('Peringatan keamanan: JWT_SECRET kurang dari 32 karakter.')
  }
  if (
    process.env.NODE_ENV === 'production' &&
    (!process.env.CORS_ORIGIN || process.env.CORS_ORIGIN.trim() === '*')
  ) {
    console.error('CORS_ORIGIN wajib diisi domain spesifik (bukan "*") pada mode production.')
    process.exit(1)
  }
  await pool.query('SELECT 1')
  app.listen(PORT, () => console.log(`SIGKP API berjalan di http://localhost:${PORT}/api`))
}

start().catch((err) => {
  console.error('Gagal start server:', err.message)
  process.exit(1)
})
