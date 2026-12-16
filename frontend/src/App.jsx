import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import Layout from './components/common/Layout';

// Pages
import Login          from './pages/Login';
import Dashboard      from './pages/Dashboard';
import Students       from './pages/Students';
import StudentDetail  from './pages/StudentDetail';
import Rooms          from './pages/Rooms';
import RoomApply      from './pages/RoomApply';
import Attendance     from './pages/Attendance';
import Leave          from './pages/Leave';
import Outings        from './pages/Outings';
import Mess           from './pages/Mess';
import MessAdmin      from './pages/MessAdmin';
import Fees           from './pages/Fees';
import Complaints     from './pages/Complaints';
import Visitors       from './pages/Visitors';
import Reports        from './pages/Reports';
import AIFlags        from './pages/AIFlags';
import Colleges       from './pages/Colleges';
import Profile        from './pages/Profile';
import QRScanner      from './pages/QRScanner';
import MonthlyBill    from './pages/MonthlyBill';
import Announcements  from './pages/Announcements';
import Feedback       from './pages/Feedback';
import StaffPortal    from './pages/StaffPortal';
import RoomRequests  from './pages/RoomRequests';
import NotFound       from './pages/NotFound';

const Guard = ({ children, roles }) => {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="min-h-screen bg-mesh flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-full border-4 border-primary-300 border-t-primary-600 animate-spin" />
        <p className="text-sm text-gray-500 font-medium">Loading HostelOS...</p>
      </div>
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.user_type)) return <Navigate to="/dashboard" replace />;
  return children;
};

const AppRoutes = () => {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={!user ? <Login /> : <Navigate to="/dashboard" />} />
      <Route path="/" element={<Navigate to="/dashboard" />} />

      <Route path="/" element={<Guard><Layout /></Guard>}>
        <Route path="dashboard"       element={<Dashboard />} />

        {/* Student self-service */}
        <Route path="rooms/apply"     element={<Guard roles={['student']}><RoomApply /></Guard>} />
        <Route path="rooms/change"    element={<Guard roles={['student']}><RoomApply /></Guard>} />

        {/* Staff management */}
        <Route path="students"        element={<Guard roles={['super_admin','college_admin','warden']}><Students /></Guard>} />
        <Route path="students/:id"    element={<Guard roles={['super_admin','college_admin','warden']}><StudentDetail /></Guard>} />
        <Route path="rooms"           element={<Guard roles={['super_admin','college_admin','warden']}><Rooms /></Guard>} />
        <Route path="room-requests"   element={<Guard roles={['super_admin','college_admin','warden']}><RoomRequests /></Guard>} />
        <Route path="attendance"      element={<Attendance />} />
        <Route path="leave"           element={<Leave />} />
        <Route path="outings"         element={<Outings />} />
        <Route path="mess"            element={<Mess />} />
        <Route path="mess/admin"      element={<Guard roles={['super_admin','college_admin','warden','mess_admin']}><MessAdmin /></Guard>} />
        <Route path="fees"            element={<Fees />} />
        <Route path="complaints"      element={<Complaints />} />
        <Route path="visitors"        element={<Guard roles={['super_admin','college_admin','warden','security_guard']}><Visitors /></Guard>} />
        <Route path="qr-scanner"      element={<Guard roles={['security_guard','warden','college_admin','super_admin','mess_admin','student']}><QRScanner /></Guard>} />
        <Route path="reports"         element={<Guard roles={['super_admin','college_admin','warden']}><Reports /></Guard>} />
        <Route path="ai-flags"        element={<Guard roles={['super_admin','college_admin','warden']}><AIFlags /></Guard>} />
        <Route path="monthly-bill"    element={<Guard roles={['super_admin','college_admin','warden']}><MonthlyBill /></Guard>} />
        <Route path="announcements"   element={<Announcements />} />
        <Route path="feedback"        element={<Feedback />} />
        <Route path="colleges"        element={<Guard roles={['super_admin']}><Colleges /></Guard>} />
        <Route path="staff"           element={<Guard roles={['staff']}><StaffPortal /></Guard>} />
        <Route path="profile"         element={<Profile />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <BrowserRouter>
          <AppRoutes />
          <Toaster position="top-right" toastOptions={{
            style: { fontFamily: 'Outfit,sans-serif', fontSize: '14px', borderRadius: '12px' },
            success: { iconTheme: { primary: '#a21caf', secondary: '#fff' } },
            error: { duration: 5000 },
          }} />
        </BrowserRouter>
      </NotificationProvider>
    </AuthProvider>
  );
}
