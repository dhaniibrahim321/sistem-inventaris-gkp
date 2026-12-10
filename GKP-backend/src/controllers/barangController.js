
const barangModel = require('../models/barangModel');
const AppError = require('../utils/AppError');
const { parsePagination, paginationMeta } = require('../utils/query');
const {
  asyncHandler,
  requireString,
  optionalString
} = require('../utils/helpers');

const MAKS_FOTO_DATA_URL = 3000000;
const MAKS_FOTO_HTTP_URL = 2048;
const FOTO_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,/i;
const FOTO_HTTP_URL_RE = /^https?:\/\//i;

function parseFotoUrl(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new AppError('Foto barang harus berupa teks URL atau data URL gambar.', 400);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (FOTO_DATA_URL_RE.test(trimmed)) {
    if (trimmed.length > MAKS_FOTO_DATA_URL) {
      throw new AppError('Ukuran foto base64 terlalu besar (maksimal sekitar 2 MB).', 400);
    }
    return trimmed;
  }

  if (FOTO_HTTP_URL_RE.test(trimmed)) {
    if (trimmed.length > MAKS_FOTO_HTTP_URL) {
      throw new AppError(`URL foto maksimal ${MAKS_FOTO_HTTP_URL} karakter.`, 400);
    }
    return trimmed;
  }

  throw new AppError(
    'Format foto_url tidak valid. Gunakan URL http(s) atau gambar JPG/PNG/WebP.',
    400
  );
}

const getAll = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query, { defaultLimit: 500, maxLimit: 500 });
  const { q = '', brand = '', varian = '' } = req.query;
  const { data, total } = await barangModel.getAll({
    q,
    brand,
    varian,
    limit: pg.limit,
    offset: pg.offset,
  });

  res.json({
    success: true,
    data,
    meta: paginationMeta(pg, total),
  });
});

// GET: Detail barang
const getById = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('ID barang tidak valid.', 400);
  }

  const data = await barangModel.getById(id);

  if (!data) {
    throw new AppError('Barang tidak ditemukan.', 404);
  }

  res.json({
    success: true,
    data
  });
});

// POST: Menambahkan barang
const create = asyncHandler(async (req, res) => {
  const data = {
    sku: requireString(req.body.sku, 'SKU'),
    nama: requireString(req.body.nama_barang, 'Nama barang'),
    varian: optionalString(req.body.varian, 'Varian', { max: 100 }) || null,
    brand: optionalString(req.body.brand, 'Brand', { max: 100 }) || null,
    foto: parseFotoUrl(req.body.foto_url),
    oleh: req.user.nama
  };

  const id = await barangModel.create(data);

  res.status(201).json({
    success: true,
    message: 'Barang berhasil ditambahkan.',
    id_barang: id
  });
});

// PUT: Mengubah barang
const update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('ID barang tidak valid.', 400);
  }

  const data = {
    sku: requireString(req.body.sku, 'SKU'),
    nama: requireString(req.body.nama_barang, 'Nama barang'),
    varian: optionalString(req.body.varian, 'Varian', { max: 100 }) || null,
    brand: optionalString(req.body.brand, 'Brand', { max: 100 }) || null,
    foto: parseFotoUrl(req.body.foto_url),
    oleh: req.user.nama
  };

  const updated = await barangModel.update(id, data);

  if (!updated) {
    throw new AppError('Barang tidak ditemukan.', 404);
  }

  res.json({
    success: true,
    message: 'Barang berhasil diperbarui.'
  });
});

// DELETE: Soft delete barang
const softDelete = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('ID barang tidak valid.', 400);
  }

  const deleted = await barangModel.softDelete(id, req.user.nama);

  if (!deleted) {
    throw new AppError('Barang tidak ditemukan.', 404);
  }

  res.json({
    success: true,
    message: 'Barang berhasil dihapus.'
  });
});

module.exports = {
  getAll,
  getById,
  create,
  update,
  softDelete
};
