
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation
} from 'react-router-dom';

import { useEffect, useRef } from 'react';

import Navbar from './components/Navbar';
import Footer from './components/Footer';

import Home from './pages/Home';
import Events from './pages/Events';
import About from './pages/About';
import Gallery from './pages/Gallery';
import Shop from './pages/Shop';
import Contact from './pages/Contact';
import Partnerships from './pages/Partnerships';
import Register from './pages/Register';
import Activate from './pages/Activate';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import ChangePassword from './pages/ChangePassword';
import MemberDashboard from './pages/MemberDashboard';

import AdminDashboard from './pages/AdminDashboard';
import AdminMembers from './pages/AdminMembers';
import AdminMerchandise from './pages/AdminMerchandise';
import AdminFeedback from './pages/AdminFeedback';
import AdminTestimonials from './pages/AdminTestimonials';
import AdminEvents from './pages/AdminEvents';
import AdminPhotos from './pages/AdminPhotos';
import AdminAdvertisements from './pages/AdminAdvertisements';
import AdminTraining from './pages/AdminTraining';
import Advertise from './pages/Advertise';
import PersonalTraining from './pages/PersonalTraining';
import AdminAnalytics from './pages/AdminAnalytics';
import Videos from './pages/Videos';
import AdminVideos from './pages/AdminVideos';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

function getVisitorId() {
  const storageKey = 'twc_analytics_visitor_id';

  try {
    let visitorId = localStorage.getItem(storageKey);

    if (!visitorId) {
      visitorId = (
        typeof crypto !== 'undefined' &&
        typeof crypto.randomUUID === 'function'
      )
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

      localStorage.setItem(storageKey, visitorId);
    }

    return visitorId;
  } catch (error) {
    // If browser storage is unavailable, use a temporary identifier.
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

// Automatically scroll to the top when the page changes.
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: 'instant'
    });
  }, [pathname]);

  return null;
}

// Track anonymous visits to public website pages.
// Track anonymous visits to public website pages.
function SiteAnalytics() {
  const { pathname } = useLocation();
  const lastTrackedPath = useRef('');

  useEffect(() => {
    // Prevent duplicate tracking of the same navigation.
    if (lastTrackedPath.current === pathname) {
      return;
    }

    lastTrackedPath.current = pathname;

    const excludedPages = [
      '/login',
      '/forgot-password',
      '/reset-password',
      '/change-password',
      '/activate',
      '/member-dashboard'
    ];

    const isAdminPage = pathname.toLowerCase().startsWith('/admin');
    const isExcludedPage = excludedPages.includes(pathname);

    if (isAdminPage || isExcludedPage) {
      return;
    }

    const visitorId = getVisitorId();

    fetch(`${API_BASE_URL}/api/analytics/visit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        visitor_id: visitorId,
        page_path: pathname
      }),
      credentials: 'omit'
    }).catch(() => {
      // Analytics failures must never interrupt website browsing.
    });

  }, [pathname]);

  return null;
}

function AppContent() {
  const location = useLocation();

  const isAccountPage = [
    '/activate',
    '/login',
    '/forgot-password',
    '/reset-password',
    '/change-password',
    '/admin-dashboard',
    '/admin/members',
    '/admin/merchandise',
    '/admin/feedback',
    '/admin/testimonials',
    '/admin/events',
    '/admin/photos',
    '/admin/videos',
    '/admin/advertisements',
    '/admin/training',
    '/admin/analytics'
  ].includes(location.pathname);

  return (
    <>
      <ScrollToTop />
      <SiteAnalytics />

      {!isAccountPage && <Navbar />}

      <Routes>
        {/* PUBLIC PAGES */}
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/partnerships" element={<Partnerships />} />
        <Route path="/register" element={<Register />} />
        <Route path="/events" element={<Events />} />

        {/* ADVERTISING AND PERSONAL TRAINING */}
        <Route path="/advertise" element={<Advertise />} />
        <Route path="/personal-training" element={<PersonalTraining />} />

        {/* MEMBER ACCOUNT */}
        <Route path="/activate" element={<Activate />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/change-password" element={<ChangePassword />} />
        <Route path="/member-dashboard" element={<MemberDashboard />} />

        {/* ADMIN DASHBOARD */}
        <Route path="/admin-dashboard" element={<AdminDashboard />} />
        <Route path="/admin/members" element={<AdminMembers />} />
        <Route path="/admin/merchandise" element={<AdminMerchandise />} />
        <Route path="/admin/feedback" element={<AdminFeedback />} />
        <Route path="/admin/testimonials" element={<AdminTestimonials />} />
        <Route path="/admin/events" element={<AdminEvents />} />
        <Route path="/admin/photos" element={<AdminPhotos />} />
        <Route path="/videos" element={<Videos />} />
        <Route path="/admin/videos" element={<AdminVideos />} />

        {/* ADMIN ADVERTISEMENTS AND TRAINING */}
        <Route
          path="/admin/advertisements"
          element={<AdminAdvertisements />}
        />

        <Route
          path="/admin/training"
          element={<AdminTraining />}
        />
        <Route
  path="/admin/analytics"
  element={<AdminAnalytics />}
/>
      </Routes>

      {!isAccountPage && <Footer />}
    </>



  );
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
