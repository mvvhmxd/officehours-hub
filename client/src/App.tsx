import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { useAuth } from './features/auth/AuthProvider';
import { homePath } from './features/auth/selectors';
import { RequireAuth } from './features/auth/RequireAuth';
import Login from './pages/Login';
import FindSlots from './pages/FindSlots';
import SlotDetail from './pages/SlotDetail';
import MyRequests from './pages/MyRequests';
import StaffSlots from './pages/StaffSlots';
import Matchmaker from './pages/Matchmaker';
import SlotBookings from './pages/SlotBookings';

function Fallback() {
  const { state } = useAuth();
  if (state.status === 'unknown') return <p role="status" className="boot">Loading…</p>;
  return <Navigate to={state.status === 'authenticated' ? homePath(state.user) : '/login'} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        <Route element={<RequireAuth roles={['student']} />}>
          <Route path="/find" element={<FindSlots />} />
          <Route path="/slots/:id" element={<SlotDetail />} />
          <Route path="/my-requests" element={<MyRequests />} />
          <Route path="/matchmaker" element={<Matchmaker />} />
        </Route>
        <Route element={<RequireAuth roles={['ta', 'professor']} />}>
          <Route path="/staff/slots" element={<StaffSlots />} />
          <Route path="/staff/slots/:id/bookings" element={<SlotBookings />} />
        </Route>
      </Route>
      <Route path="*" element={<Fallback />} />
    </Routes>
  );
}
