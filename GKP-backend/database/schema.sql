-- =====================================================================
-- SIGKP - Skema Database (MySQL 8 / MariaDB 10.4+ / XAMPP)
-- ---------------------------------------------------------------------
-- Catatan desain:
--  * Semua PK/FK & kolom kuantitas memakai INT UNSIGNED: stok tidak mungkin
--    negatif dan pengurangan di bawah 0 otomatis ditolak oleh database.
--  * Soft delete: tabel referensi (users, barang, kloter_stok) memakai kolom
--    is_deleted. Data TIDAK PERNAH dihapus fisik karena dirujuk tabel log.
--  * Tabel log bersifat append-only (FK ON DELETE RESTRICT).
--  * Timestamp memakai DATETIME (bebas masalah tahun 2038 pada TIMESTAMP).
-- =====================================================================

CREATE DATABASE IF NOT EXISTS sigkp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE sigkp;

CREATE TABLE IF NOT EXISTS users (
  id_user     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username    VARCHAR(50)  NOT NULL,
  password    VARCHAR(255) NOT NULL,
  role        VARCHAR(30)  NOT NULL DEFAULT 'staf_gudang',
  status      VARCHAR(20)  NOT NULL DEFAULT 'aktif',
  nama        VARCHAR(100) NOT NULL,
  is_deleted  TINYINT(1)   NOT NULL DEFAULT 0,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_users_username UNIQUE (username),
  CONSTRAINT chk_users_deleted CHECK (is_deleted IN (0, 1)),
  CONSTRAINT chk_users_status CHECK (status IN ('pending', 'aktif', 'ditolak', 'nonaktif'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_requests (
  id_reset      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_user       INT UNSIGNED NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  status        VARCHAR(20)  NOT NULL DEFAULT 'pending',
  processed_by  INT UNSIGNED NULL,
  processed_at  DATETIME     NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_reset_user         FOREIGN KEY (id_user)      REFERENCES users(id_user) ON DELETE RESTRICT,
  CONSTRAINT fk_reset_processed_by FOREIGN KEY (processed_by) REFERENCES users(id_user) ON DELETE RESTRICT,
  CONSTRAINT chk_reset_status      CHECK (status IN ('pending', 'disetujui', 'ditolak')),
  INDEX idx_reset_status_created (status, created_at),
  INDEX idx_reset_user_status (id_user, status)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- barang: master data (identitas barang saja, tanpa stok)
-- SKU tetap UNIQUE walau barang di-soft-delete agar riwayat tidak ambigu.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS barang (
  id_barang    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sku          VARCHAR(50)  NOT NULL,
  nama_barang  VARCHAR(150) NOT NULL,
  varian       VARCHAR(100) NULL,
  brand        VARCHAR(100) NULL,
  foto_url     MEDIUMTEXT   NULL,                 -- URL atau data-URL base64 (<= 2 MB dari frontend)
  is_deleted   TINYINT(1)   NOT NULL DEFAULT 0,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_barang_sku UNIQUE (sku),
  CONSTRAINT chk_barang_deleted CHECK (is_deleted IN (0, 1)),
  INDEX idx_barang_aktif_nama (is_deleted, nama_barang),
  INDEX idx_barang_brand (brand)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- kloter_stok: entitas pusat penyimpanan stok (per batch / kedaluwarsa)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kloter_stok (
  id_kloter            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_barang            INT UNSIGNED NOT NULL,
  nama_kloter          VARCHAR(50)  NOT NULL,
  tanggal_kedaluwarsa  DATE         NULL,
  stok_gudang          INT UNSIGNED NOT NULL DEFAULT 0,
  stok_display         INT UNSIGNED NOT NULL DEFAULT 0,
  is_deleted           TINYINT(1)   NOT NULL DEFAULT 0,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_kloter_barang FOREIGN KEY (id_barang) REFERENCES barang(id_barang)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Nama kloter unik per barang (termasuk yang sudah soft-delete) agar
  -- penomoran "Kloter N" tidak pernah bentrok dengan riwayat lama.
  CONSTRAINT uq_kloter_nama UNIQUE (id_barang, nama_kloter),
  CONSTRAINT chk_kloter_deleted CHECK (is_deleted IN (0, 1)),
  -- Dropdown kloter per barang (FIFO): WHERE id_barang=? AND is_deleted=0 ORDER BY tanggal_kedaluwarsa
  INDEX idx_kloter_barang_aktif_exp (id_barang, is_deleted, tanggal_kedaluwarsa),
  -- Dashboard "mendekati kedaluwarsa": WHERE is_deleted=0 AND tanggal_kedaluwarsa <= ?
  INDEX idx_kloter_aktif_exp (is_deleted, tanggal_kedaluwarsa)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- log_barang_masuk: setiap pencatatan masuk membuat tepat SATU kloter baru
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS log_import (
  id_import          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  jenis              VARCHAR(30)  NOT NULL,
  nama_file          VARCHAR(255) NOT NULL,
  hash_file          CHAR(64)     NOT NULL,
  jumlah_baris       INT UNSIGNED NOT NULL DEFAULT 0,
  jumlah_barang_baru INT UNSIGNED NOT NULL DEFAULT 0,
  jumlah_kloter      INT UNSIGNED NOT NULL DEFAULT 0,
  total_qty          INT UNSIGNED NOT NULL DEFAULT 0,
  id_user            INT UNSIGNED NOT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_import_hash_jenis (hash_file, jenis),
  CONSTRAINT fk_import_user FOREIGN KEY (id_user) REFERENCES users(id_user) ON DELETE RESTRICT,
  INDEX idx_import_jenis_tgl (jenis, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS log_barang_masuk (
  id_masuk       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_kloter      INT UNSIGNED  NOT NULL,
  jumlah         INT UNSIGNED  NOT NULL,
  tanggal_masuk  DATE          NOT NULL,
  lokasi_rak     VARCHAR(100)  NULL,
  catatan        VARCHAR(1000) NULL,
  id_user        INT UNSIGNED  NOT NULL,
  id_import      INT UNSIGNED  NULL,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_masuk_kloter FOREIGN KEY (id_kloter) REFERENCES kloter_stok(id_kloter) ON DELETE RESTRICT,
  CONSTRAINT fk_masuk_user   FOREIGN KEY (id_user)   REFERENCES users(id_user)         ON DELETE RESTRICT,
  CONSTRAINT fk_masuk_import FOREIGN KEY (id_import) REFERENCES log_import(id_import)  ON DELETE RESTRICT,
  CONSTRAINT chk_masuk_jumlah CHECK (jumlah > 0),
  INDEX idx_masuk_tgl (tanggal_masuk, id_masuk),
  INDEX idx_masuk_user (id_user),
  INDEX idx_masuk_import (id_import)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- log_pergerakan: perpindahan stok Gudang -> Display dalam satu kloter
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS log_pergerakan (
  id_pergerakan   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_kloter       INT UNSIGNED  NOT NULL,
  jumlah_pindah   INT UNSIGNED  NOT NULL,
  tanggal_pindah  DATE          NOT NULL,
  letak_rak       VARCHAR(100)  NULL,
  catatan         VARCHAR(1000) NULL,
  id_user         INT UNSIGNED  NOT NULL,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pindah_kloter FOREIGN KEY (id_kloter) REFERENCES kloter_stok(id_kloter) ON DELETE RESTRICT,
  CONSTRAINT fk_pindah_user   FOREIGN KEY (id_user)   REFERENCES users(id_user)         ON DELETE RESTRICT,
  CONSTRAINT chk_pindah_jumlah CHECK (jumlah_pindah > 0),
  INDEX idx_pindah_tgl (tanggal_pindah, id_pergerakan),
  INDEX idx_pindah_kloter_tgl (id_kloter, tanggal_pindah),
  INDEX idx_pindah_user (id_user)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- stok_opname (modul anggota tim lain) - tipe FK disesuaikan ke UNSIGNED
-- agar kompatibel dengan PK kloter_stok & users.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stok_opname (
  id_opname            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_kloter            INT UNSIGNED NOT NULL,
  sku                  VARCHAR(50)  NULL,
  nama_barang          VARCHAR(150) NULL,
  varian               VARCHAR(100) NULL,
  brand                VARCHAR(100) NULL,
  tanggal_opname       DATE         NOT NULL,
  stok_sistem_display  INT UNSIGNED NOT NULL,
  stok_fisik_display   INT UNSIGNED NOT NULL,
  selisih              INT          NOT NULL,
  status               ENUM('sesuai','kurang','lebih') NOT NULL,
  catatan              VARCHAR(500) NULL,
  id_user              INT UNSIGNED NOT NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_opname_kloter FOREIGN KEY (id_kloter) REFERENCES kloter_stok(id_kloter) ON DELETE RESTRICT,
  CONSTRAINT fk_opname_user   FOREIGN KEY (id_user)   REFERENCES users(id_user)         ON DELETE RESTRICT,
  INDEX idx_opname_tgl (tanggal_opname, id_opname),
  INDEX idx_opname_user (id_user)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- [Nawaf] log_stok: penyesuaian manual & pengurangan stok display (halaman Stok Barang)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS log_stok (
  id_log_stok        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_kloter          INT UNSIGNED NOT NULL,
  jenis              ENUM('penyesuaian','pengurangan') NOT NULL,
  stok_gudang_lama   INT UNSIGNED NOT NULL,
  stok_display_lama  INT UNSIGNED NOT NULL,
  stok_gudang_baru   INT UNSIGNED NOT NULL,
  stok_display_baru  INT UNSIGNED NOT NULL,
  catatan            TEXT         NULL,
  id_user            INT UNSIGNED NOT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_log_stok_kloter FOREIGN KEY (id_kloter) REFERENCES kloter_stok(id_kloter) ON DELETE RESTRICT,
  CONSTRAINT fk_log_stok_user   FOREIGN KEY (id_user)   REFERENCES users(id_user)         ON DELETE RESTRICT,
  INDEX idx_log_stok_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS log_penjualan (
  id_penjualan       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_import          INT UNSIGNED NOT NULL,
  order_no           VARCHAR(80)  NOT NULL,
  id_barang          INT UNSIGNED NOT NULL,
  id_kloter          INT UNSIGNED NOT NULL,
  sku                VARCHAR(50)  NOT NULL,
  jumlah             INT UNSIGNED NOT NULL,
  tanggal_penjualan  DATE         NOT NULL,
  waktu_order        DATETIME     NULL,
  id_user            INT UNSIGNED NOT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_penjualan_import FOREIGN KEY (id_import) REFERENCES log_import(id_import)  ON DELETE RESTRICT,
  CONSTRAINT fk_penjualan_barang FOREIGN KEY (id_barang) REFERENCES barang(id_barang)      ON DELETE RESTRICT,
  CONSTRAINT fk_penjualan_kloter FOREIGN KEY (id_kloter) REFERENCES kloter_stok(id_kloter) ON DELETE RESTRICT,
  CONSTRAINT fk_penjualan_user   FOREIGN KEY (id_user)   REFERENCES users(id_user)         ON DELETE RESTRICT,
  CONSTRAINT chk_penjualan_jumlah CHECK (jumlah > 0),
  CONSTRAINT uq_penjualan_order_sku_kloter UNIQUE (order_no, sku, id_kloter),
  INDEX idx_penjualan_order_sku (order_no, sku),
  INDEX idx_penjualan_tgl (tanggal_penjualan, id_penjualan),
  INDEX idx_penjualan_import (id_import),
  INDEX idx_penjualan_kloter (id_kloter),
  INDEX idx_penjualan_user (id_user)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- log_aktivitas: mencatat aktivitas pada modul Kelola Data Barang
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS log_aktivitas (
  id_aktivitas INT AUTO_INCREMENT PRIMARY KEY,
  jenis VARCHAR(30) NOT NULL,
  sku VARCHAR(50) NOT NULL,
  nama_barang VARCHAR(150) NOT NULL,
  keterangan TEXT NOT NULL,
  oleh VARCHAR(100) NOT NULL DEFAULT 'Admin',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_aktivitas_tanggal (created_at),
  INDEX idx_aktivitas_sku (sku),
  INDEX idx_aktivitas_jenis (jenis)
) ENGINE=InnoDB;