
import { useState, useEffect } from 'react';
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';

import MainLayout from './components/layout/MainLayout';
import ProtectedRoute from './components/ProtectedRoute';

import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import BarangPage from './pages/BarangPage';
import BarangMasukPage from './pages/BarangMasukPage';
import PergerakanPage from './pages/PergerakanPage';
import TransferCabangPage from './pages/TransferCabangPage';
import ReturBarangPage from './pages/ReturBarangPage';
import StokPage from './pages/StokPage';
import StockOpnamePage from './pages/StockOpnamePage';
import RiwayatPage from './pages/RiwayatPage';
import SettingsPage from './pages/SettingsPage';

import { getBarang, getRiwayat } from './services/api';
import { syncCurrentUser } from './services/userService';

function App() {
  const [barang, setBarang] = useState([]);
  const [riwayat, setRiwayat] = useState([]);
  const [, setAuthTick] = useState(0);

async function refreshData() {
  const [dataBarang, dataRiwayat] = await Promise.all([
    getBarang(),
    getRiwayat(),
  ]);

  setBarang(dataBarang);
  setRiwayat(dataRiwayat);
}

  useEffect(() => {
    const onAuthUpdated = () => setAuthTick((n) => n + 1);
    window.addEventListener('auth-user-updated', onAuthUpdated);
    if (localStorage.getItem('token')) {
      syncCurrentUser().catch(() => {});
      refreshData().catch((error) => {
        console.error('Gagal mengambil data:', error);
      });
    }
    return () => window.removeEventListener('auth-user-updated', onAuthUpdated);
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LoginPage onLoginSuccess={refreshData} />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            <Route
              path="/dashboard"
              element={<DashboardPage barang={barang} riwayat={riwayat} />}
            />

            <Route
              path="/pergerakan"
              element={
                <PergerakanPage
                  barang={barang}
                  setBarang={setBarang}
                  setRiwayat={setRiwayat}
                />
              }
            />

            <Route
              path="/stok"
              element={
                <StokPage
                  barang={barang}
                  setBarang={setBarang}
                  setRiwayat={setRiwayat}
                />
              }
            />

            <Route
              path="/stok/gudang"
              element={
                <StokPage
                  barang={barang}
                  setBarang={setBarang}
                  setRiwayat={setRiwayat}
                />
              }
            />

            <Route
              path="/stok/display"
              element={
                <StokPage
                  barang={barang}
                  setBarang={setBarang}
                  setRiwayat={setRiwayat}
                />
              }
            />

            <Route
              path="/stok/kedaluwarsa"
              element={
                <StokPage
                  barang={barang}
                  setBarang={setBarang}
                  setRiwayat={setRiwayat}
                />
              }
            />

            <Route
              path="/riwayat"
              element={<RiwayatPage riwayat={riwayat} setRiwayat={setRiwayat} />}
            />

            <Route path="/pengaturan" element={<SettingsPage />} />

            <Route element={<ProtectedRoute allowedRoles={['super_admin', 'admin']} />}>
              <Route
                path="/barang"
                element={<BarangPage barang={barang} refreshData={refreshData} />}
              />

              <Route
                path="/barang-masuk"
                element={
                  <BarangMasukPage
                    barang={barang}
                    setBarang={setBarang}
                    setRiwayat={setRiwayat}
                    refreshData={refreshData}
                  />
                }
              />

              <Route
                path="/pergerakan/transfer-cabang"
                element={
                  <TransferCabangPage
                    barang={barang}
                    setRiwayat={setRiwayat}
                  />
                }
              />

              <Route
                path="/pergerakan/retur-rusak"
                element={
                  <ReturBarangPage
                    barang={barang}
                    setRiwayat={setRiwayat}
                  />
                }
              />

              <Route
                path="/stock-opname"
                element={
                  <StockOpnamePage
                    barang={barang}
                    setBarang={setBarang}
                    setRiwayat={setRiwayat}
                  />
                }
              />
            </Route>
          </Route>
        </Route>

        <Route
          path="*"
          element={
            <Navigate
              to={localStorage.getItem('token') ? '/dashboard' : '/'}
              replace
            />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
