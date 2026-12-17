import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { useAuth } from './features/auth/AuthProvider';
import { homePath } from './features/auth/selectors';
import { RequireAuth } from './features/auth/RequireAuth';
import Login from './pages/Login';
import Signup from './pages/Signup';
import FindSlots from './pages/FindSlots';
import SlotDetail from './pages/SlotDetail';
import MyRequests from './pages/MyRequests';
import StaffSlots from './pages/StaffSlots';
import Matchmaker from './pages/Matchmaker';
import SlotBookings from './pages/SlotBookings';
import Profile from './pages/Profile';
import ProfileEdit from './pages/ProfileEdit';
import Teams from './pages/Teams';
import TeamNew from './pages/TeamNew';
import TeamDetail from './pages/TeamDetail';

function Fallback() {
  const { state } = useAuth();
  if (state.status === 'unknown') return <p role="status" className="boot">Loading…</p>;
  return <Navigate to={state.status === 'authenticated' ? homePath(state.user) : '/login'} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        {/* Every signed-in person has a profile and can see the team board. */}
        <Route path="/profile" element={<Profile />} />
        <Route path="/profile/edit" element={<ProfileEdit />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/teams/new" element={<TeamNew />} />
        <Route path="/teams/:id" element={<TeamDetail />} />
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
