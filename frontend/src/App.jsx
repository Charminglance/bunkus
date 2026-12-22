import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import Layout from './components/common/Layout';

// Pages are loaded on demand so the first bundle stays small.
const Login          = lazy(() => import('./pages/Login'));
const Dashboard      = lazy(() => import('./pages/Dashboard'));
const Students       = lazy(() => import('./pages/Students'));
const StudentDetail  = lazy(() => import('./pages/StudentDetail'));
const Rooms          = lazy(() => import('./pages/Rooms'));
const RoomApply      = lazy(() => import('./pages/RoomApply'));
const Attendance     = lazy(() => import('./pages/Attendance'));
const Leave          = lazy(() => import('./pages/Leave'));
const Outings        = lazy(() => import('./pages/Outings'));
const Mess           = lazy(() => import('./pages/Mess'));
const MessAdmin      = lazy(() => import('./pages/MessAdmin'));
const Fees           = lazy(() => import('./pages/Fees'));
const Complaints     = lazy(() => import('./pages/Complaints'));
const Visitors       = lazy(() => import('./pages/Visitors'));
const Reports        = lazy(() => import('./pages/Reports'));
const AIFlags        = lazy(() => import('./pages/AIFlags'));
const Colleges       = lazy(() => import('./pages/Colleges'));
const Profile        = lazy(() => import('./pages/Profile'));
const QRScanner      = lazy(() => import('./pages/QRScanner'));
const MonthlyBill    = lazy(() => import('./pages/MonthlyBill'));
const Announcements  = lazy(() => import('./pages/Announcements'));
const Feedback       = lazy(() => import('./pages/Feedback'));
const StaffPortal    = lazy(() => import('./pages/StaffPortal'));
const RoomRequests   = lazy(() => import('./pages/RoomRequests'));
const Laundry        = lazy(() => import('./pages/Laundry'));
const NotFound       = lazy(() => import('./pages/NotFound'));

const PageLoader = () => (
  <div className="min-h-screen bg-mesh flex items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <div className="w-10 h-10 rounded-full border-4 border-primary-300 border-t-primary-600 animate-spin" />
      <p className="text-sm text-gray-500 font-medium">Loading Bunkus...</p>
    </div>
  </div>
);

const Guard = ({ children, roles }) => {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.user_type)) return <Navigate to="/dashboard" replace />;
  return children;
};

const LEAVE_STAFF = ['super_admin', 'college_admin', 'warden', 'security_guard'];
const OUTING_STAFF = ['super_admin', 'college_admin', 'warden', 'security_guard', 'staff'];

// Staff leave page. Students are sent to their own leave page.
const LeaveRoute = () => {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.user_type === 'student') return <Navigate to="/my-leave" replace />;
  if (!LEAVE_STAFF.includes(user.user_type)) return <Navigate to="/dashboard" replace />;
  return <Leave />;
};

// Staff outings page. Students are sent to their own outings page.
const OutingsRoute = () => {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.user_type === 'student') return <Navigate to="/my-outings" replace />;
  if (!OUTING_STAFF.includes(user.user_type)) return <Navigate to="/dashboard" replace />;
  return <Outings />;
};

const AppRoutes = () => {
  const { user } = useAuth();
  return (
    <Suspense fallback={<PageLoader />}>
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
          <Route path="laundry"         element={<Guard roles={['super_admin','college_admin','warden','staff','student']}><Laundry /></Guard>} />
          {/* Old notification links */}
          <Route path="rooms/applications"    element={<Navigate to="/room-requests" replace />} />
          <Route path="rooms/change-requests" element={<Navigate to="/room-requests?tab=changes" replace />} />
          <Route path="attendance"      element={<Guard roles={['super_admin','college_admin','warden','student','security_guard']}><Attendance /></Guard>} />
          <Route path="leave"           element={<LeaveRoute />} />
          <Route path="my-leave"        element={<Guard roles={['student']}><Leave /></Guard>} />
          <Route path="outings"         element={<OutingsRoute />} />
          <Route path="my-outings"      element={<Guard roles={['student']}><Outings /></Guard>} />
          <Route path="mess"            element={<Guard roles={['super_admin','college_admin','warden','mess_admin','student']}><Mess /></Guard>} />
          <Route path="mess/admin"      element={<Guard roles={['super_admin','college_admin','warden','mess_admin']}><MessAdmin /></Guard>} />
          <Route path="fees"            element={<Guard roles={['super_admin','college_admin','warden','student']}><Fees /></Guard>} />
          <Route path="complaints"      element={<Guard roles={['super_admin','college_admin','warden','student','mess_admin','staff']}><Complaints /></Guard>} />
          <Route path="visitors"        element={<Guard roles={['super_admin','college_admin','warden','security_guard']}><Visitors /></Guard>} />
          <Route path="qr-scanner"      element={<Guard roles={['security_guard','warden','college_admin','super_admin','student']}><QRScanner /></Guard>} />
          <Route path="reports"         element={<Guard roles={['super_admin','college_admin','warden']}><Reports /></Guard>} />
          <Route path="ai-flags"        element={<Guard roles={['super_admin','college_admin','warden']}><AIFlags /></Guard>} />
          <Route path="monthly-bill"    element={<Guard roles={['super_admin','college_admin','warden']}><MonthlyBill /></Guard>} />
          <Route path="announcements"   element={<Announcements />} />
          <Route path="feedback"        element={<Guard roles={['super_admin','college_admin','warden','student']}><Feedback /></Guard>} />
          <Route path="colleges"        element={<Guard roles={['super_admin']}><Colleges /></Guard>} />
          <Route path="staff"           element={<Guard roles={['staff']}><StaffPortal /></Guard>} />
          <Route path="profile"         element={<Profile />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <BrowserRouter>
          <AppRoutes />
          <Toaster position="top-right" toastOptions={{
            style: { fontFamily: 'Outfit,sans-serif', fontSize: '14px', borderRadius: '12px',
              background: 'var(--app-surface, #fff)', color: 'var(--app-ink)' },
            success: { iconTheme: { primary: '#1d4ed8', secondary: '#fff' } },
            error: { duration: 5000 },
          }} />
        </BrowserRouter>
      </NotificationProvider>
    </AuthProvider>
  );
}
