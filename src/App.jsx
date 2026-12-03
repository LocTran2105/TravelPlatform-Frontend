import { lazy, Suspense } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom';

import useRoleSync from './utils/useRoleSync';
import Toaster from './components/Toaster';
import ConfirmDialog from './components/ConfirmDialog';
import SiteThemeRoot from './components/site/SiteThemeRoot';
import RouteTitle from './components/site/RouteTitle';
import PageLoader from './components/site/PageLoader';

// Trang chủ tải ngay; các trang còn lại tải khi mở tới (bundle đầu nhẹ hơn nhiều trên 4G).

// Traveller
import Home from './components/Home';
const Login = lazy(() => import('./components/Login'));
const Register = lazy(() => import('./components/Register'));
const ResetPassword = lazy(() => import('./components/ResetPassword'));
const VerifyEmail = lazy(() => import('./components/VerifyEmail'));
const Profile = lazy(() => import('./components/Profile')); // Đây là trang Settings sửa mật khẩu/tên
const PlanTrip = lazy(() => import('./components/PlanTrip'));
const TripDetail = lazy(() => import('./components/TripDetail'));
const Community = lazy(() => import('./components/Community'));
const PublicProfile = lazy(() => import('./components/PublicProfile'));
const PostPage = lazy(() => import('./components/PostPage'));
const InvitePage = lazy(() => import('./components/InvitePage'));
const SharePage = lazy(() => import('./components/SharePage'));
const Notifications = lazy(() => import('./pages/Notifications'));

// Phân quyền và Layout
import ProtectedRoute from './routes/ProtectedRoute';
const PartnerLayout = lazy(() => import('./layouts/PartnerLayout'));
const AdminLayout = lazy(() => import('./layouts/AdminLayout'));

// Partner
const PartnerApplication = lazy(() => import('./pages/partner/PartnerApplication'));
const BecomePartner = lazy(() => import('./pages/partner/BecomePartner'));
const PartnerDashboard = lazy(() => import('./pages/partner/PartnerDashboard'));
const PartnerBusiness = lazy(() => import('./pages/partner/PartnerBusiness'));
const PartnerSubmissions = lazy(() => import('./pages/partner/PartnerSubmissions'));

// Admin
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminApplications = lazy(() => import('./pages/admin/AdminApplications'));
const AdminSubmissions = lazy(() => import('./pages/admin/AdminSubmissions'));
const AdminBusinesses = lazy(() => import('./pages/admin/AdminBusinesses'));

// CSS
import './styles/partner-admin.css';
import './styles/portal.css';
import './styles/site.css';
import './styles/site-dark.css';

//Report
const ModeratorLayout = lazy(() => import('./layouts/ModeratorLayout'));
const ModerationDashboard = lazy(() => import('./pages/moderator/ModerationDashboard'));
const ModerationQueue = lazy(() => import('./pages/moderator/ModerationQueue'));
const ModerationDetail = lazy(() => import('./pages/moderator/ModerationDetail'));
const ModerationHistory = lazy(() => import('./pages/moderator/ModerationHistory'));

const AdminModerators = lazy(() => import('./pages/admin/AdminModerators'));
const AdminRecruitments = lazy(() => import('./pages/admin/AdminRecruitments'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const RecruitmentListPage = lazy(() => import('./pages/ModeratorRecruitment').then((m) => ({ default: m.RecruitmentListPage })));
const RecruitmentDetailPage = lazy(() => import('./pages/ModeratorRecruitment').then((m) => ({ default: m.RecruitmentDetailPage })));

function App() {
  // Kiểm tra JWT và đồng bộ vai trò (cấp/thu hồi quyền) khi mở ứng dụng
  useRoleSync();

  return (
    <BrowserRouter>
      <SiteThemeRoot />
      <Toaster />
      <ConfirmDialog />
      <RouteTitle />
      <Suspense fallback={<PageLoader />}>
      <Routes>

        {/* ================= PUBLIC / TRAVELLER ================= */}

        <Route path="/" element={<Home />} />
        <Route path="/home" element={<Home />} />

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* Nhập mã 6 số gửi qua email để kích hoạt tài khoản vừa đăng ký */}
        <Route path="/verify-email" element={<VerifyEmail />} />

        {/* Tách riêng trang Cài đặt tài khoản */}
        <Route path="/settings" element={<Profile />} /> 
        
        {/* Trang hồ sơ mạng xã hội (Public Profile) */}
        <Route path="/profile" element={<PublicProfile />} /> 
        <Route path="/profile/:username" element={<PublicProfile />} />

        <Route path="/plan" element={<PlanTrip />} />
        <Route path="/trips/:tripId" element={<TripDetail />} />

        {/* Mở lời mời tham gia chuyến đi từ link trong email */}
        <Route path="/invite/:token" element={<InvitePage />} />

        {/* Mở link chia sẻ chuyến đi (nút Share) */}
        <Route path="/share/:token" element={<SharePage />} />
        <Route path="/community" element={<Community />} />
        <Route path="/posts/:postId" element={<PostPage />} />

        {/* Thông báo (trang tự chuyển về /login nếu chưa đăng nhập) */}
        <Route path="/notifications" element={<Notifications />} />

        {/* Tuyển kiểm duyệt viên: ai cũng xem được, nộp đơn cần đăng nhập */}
        <Route path="/tuyen-kiem-duyet-vien" element={<RecruitmentListPage />} />
        <Route path="/tuyen-kiem-duyet-vien/:id" element={<RecruitmentDetailPage />} />


        {/* ================= PARTNER APPLICATION ================= */}

        {/* Trang giới thiệu công khai cho đơn vị muốn làm đối tác */}
        <Route path="/tro-thanh-doi-tac" element={<BecomePartner />} />

        <Route
          path="/partner-application"
          element={
            <ProtectedRoute allowedRoles={['ROLE_TRAVELLER']}>
              <PartnerApplication />
            </ProtectedRoute>
          }
        />


        {/* ================= PARTNER PORTAL ================= */}

        <Route
          element={
            <ProtectedRoute allowedRoles={['ROLE_PARTNER']}>
              <PartnerLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/partner" element={<PartnerDashboard />} />

          <Route
            path="/partner/businesses"
            element={<PartnerBusiness />}
          />

          <Route
            path="/partner/submissions"
            element={<PartnerSubmissions />}
          />
        </Route>


        {/* ================= ADMIN PORTAL ================= */}

        <Route
          element={
            <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/admin" element={<AdminDashboard />} />

          <Route
            path="/admin/applications"
            element={<AdminApplications />}
          />

          <Route
            path="/admin/submissions"
            element={<AdminSubmissions />}
          />

          <Route
            path="/admin/businesses"
            element={<AdminBusinesses />}
          />

          <Route
            path="/admin/users"
            element={<AdminUsers />}
          />

          <Route
            path="/admin/moderators"
            element={<AdminModerators />}
          />

          <Route
            path="/admin/recruitments"
            element={<AdminRecruitments />}
          />
        </Route>


        {/* ================= MODERATOR PORTAL ================= */}

        <Route
          element={
            <ProtectedRoute allowedRoles={['ROLE_MODERATOR', 'ROLE_ADMIN']}>
              <ModeratorLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/moderation" element={<ModerationDashboard />} />

          <Route
            path="/moderation/queue"
            element={<ModerationQueue />}
          />

          <Route
            path="/moderation/content/:type/:id"
            element={<ModerationDetail />}
          />

          <Route
            path="/moderation/history"
            element={<ModerationHistory />}
          />
        </Route>


        {/* ================= NOT FOUND ================= */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;