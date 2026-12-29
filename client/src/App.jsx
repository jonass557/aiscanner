import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Spinner from './components/ui/Spinner.jsx';
import PageTracker from './components/common/PageTracker.jsx';
import RouteSeo from './components/common/RouteSeo.jsx';
import WhatsAppButton from './components/common/WhatsAppButton.jsx';

// Landing + auth are eager (small, first-paint critical for marketing & smooth auth transitions).
import LandingPage from './pages/LandingPage.jsx';
import Login from './pages/auth/Login.jsx';
import Register from './pages/auth/Register.jsx';
import ForgotPassword from './pages/auth/ForgotPassword.jsx';
import ResetPassword from './pages/auth/ResetPassword.jsx';
import VerifyEmail from './pages/auth/VerifyEmail.jsx';

// Everything behind auth is lazy-loaded for a lean initial bundle.

const DashboardLayout = lazy(() => import('./layouts/DashboardLayout.jsx'));
const Overview = lazy(() => import('./pages/dashboard/Overview.jsx'));
const ChartVision = lazy(() => import('./pages/dashboard/ChartVision.jsx'));
const AssistantChat = lazy(() => import('./pages/dashboard/AssistantChat.jsx'));
const Scanner = lazy(() => import('./pages/dashboard/Scanner.jsx'));
const MultiTimeframe = lazy(() => import('./pages/dashboard/MultiTimeframe.jsx'));
const Opportunities = lazy(() => import('./pages/dashboard/Opportunities.jsx'));
const TradingJournal = lazy(() => import('./pages/dashboard/TradingJournal.jsx'));
const Backtesting = lazy(() => import('./pages/dashboard/Backtesting.jsx'));
const Mentor = lazy(() => import('./pages/dashboard/Mentor.jsx'));
const TradeValidator = lazy(() => import('./pages/dashboard/TradeValidator.jsx'));
const PositionCalculator = lazy(() => import('./pages/dashboard/PositionCalculator.jsx'));
const ManagedTrading = lazy(() => import('./pages/dashboard/ManagedTrading.jsx'));
const TradingDelegate = lazy(() => import('./pages/dashboard/TradingDelegate.jsx'));
const EconomicNews = lazy(() => import('./pages/dashboard/EconomicNews.jsx'));
const VoiceAssistant = lazy(() => import('./pages/dashboard/VoiceAssistant.jsx'));
const History = lazy(() => import('./pages/dashboard/History.jsx'));
const AnalysisDetail = lazy(() => import('./pages/dashboard/AnalysisDetail.jsx'));
const Subscription = lazy(() => import('./pages/dashboard/Subscription.jsx'));
const Referral = lazy(() => import('./pages/dashboard/Referral.jsx'));
const PartnerDashboard = lazy(() => import('./pages/dashboard/PartnerDashboard.jsx'));
const Profile = lazy(() => import('./pages/dashboard/Profile.jsx'));
const Settings = lazy(() => import('./pages/dashboard/Settings.jsx'));

import AdminLayout from './layouts/AdminLayout.jsx';
import AdminOverview from './pages/admin/AdminOverview.jsx';
import AdminAnalytics from './pages/admin/AdminAnalytics.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';
import AdminStrategies from './pages/admin/AdminStrategies.jsx';
import AdminPlans from './pages/admin/AdminPlans.jsx';
import AdminPartnership from './pages/admin/AdminPartnership.jsx';
import AdminReviews from './pages/admin/AdminReviews.jsx';
import AdminLogs from './pages/admin/AdminLogs.jsx';
import AdminAIConfig from './pages/admin/AdminAIConfig.jsx';

const ToolsPage = lazy(() => import('./pages/ToolsPage.jsx'));
const FeatureSharePage = lazy(() => import('./pages/FeatureSharePage.jsx'));
const SharedChartPage = lazy(() => import('./pages/SharedChartPage.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/tools" element={<ToolsPage />} />
        <Route path="/feature/:slug" element={<FeatureSharePage />} />
        <Route path="/share/chart/:shareId" element={<SharedChartPage />} />
        <Route path="/plans" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />

        {/* Dashboard (auth required) */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Overview />} />
          <Route path="chart-vision" element={<ChartVision />} />
          <Route path="assistant" element={<AssistantChat />} />
          <Route path="scanner" element={<Scanner />} />
          <Route path="multi-timeframe" element={<MultiTimeframe />} />
          <Route path="opportunities" element={<Opportunities />} />
          <Route path="journal" element={<TradingJournal />} />
          <Route path="backtesting" element={<Backtesting />} />
          <Route path="mentor" element={<Mentor />} />
          <Route path="trade-validator" element={<TradeValidator />} />
          <Route path="calculator" element={<PositionCalculator />} />
          <Route path="managed-trading" element={<ManagedTrading />} />
          <Route path="delegate" element={<TradingDelegate />} />
          <Route path="economic-news" element={<EconomicNews />} />
          <Route path="voice-assistant" element={<VoiceAssistant />} />
          <Route path="history" element={<History />} />
          <Route path="history/:id" element={<AnalysisDetail />} />
          <Route path="subscription" element={<Subscription />} />
          <Route path="partner" element={<PartnerDashboard />} />
          <Route path="referral" element={<Referral />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        {/* Admin (admin role required) */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute adminOnly>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminOverview />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="strategies" element={<AdminStrategies />} />
          <Route path="plans" element={<AdminPlans />} />
          <Route path="partnership" element={<AdminPartnership />} />
          <Route path="reviews" element={<AdminReviews />} />
          <Route path="logs" element={<AdminLogs />} />
          <Route path="ai-config" element={<AdminAIConfig />} />
        </Route>

        <Route path="/partner" element={<Navigate to="/dashboard/partner" replace />} />
        <Route path="/404" element={<NotFound />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Routes>
      <RouteSeo />
      <PageTracker />
      <WhatsAppButton />
    </Suspense>
  );
}
