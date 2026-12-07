import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { api } from './services/api';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import LandingPage from './pages/LandingPage';
import AdminDashboard from './pages/AdminDashboard';
import MemberDashboard from './pages/MemberDashboard';
import YogaAdminDashboard from './pages/YogaAdminDashboard';
import YogaMemberDashboard from './pages/YogaMemberDashboard';
import UserAccountsPage from './pages/UserAccountsPage';
import MeetSettingsPage from './pages/MeetSettingsPage';

function MainApp() {
  const { user, loading, isAdmin, isOperationalAdmin } = useAuth();
  const [settings, setSettings] = useState(null);
  const [activeSection, setActiveSection] = useState('home'); // 'home' | 'accounts' | 'settings' | 'athletics' | 'yoga'

  useEffect(() => {
    if (user) {
      setActiveSection('home');
      loadSettings();
    } else {
      setActiveSection('home');
      setSettings(null);
    }
  }, [user?.id, user?.role]);

  async function loadSettings() {
    try {
      const res = await api.getSettings();
      if (res.success) {
        setSettings(res.settings);
      }
    } catch (e) {
      // ignore
    }
  }

  function handleNavigate(sectionId) {
    if (sectionId === 'accounts' && !isAdmin) return;
    if (sectionId === 'settings' && !isOperationalAdmin) return;
    setActiveSection(sectionId);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white text-sm font-medium">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-400">Loading All India Inter NIT Athletics & Yoga 2026-27 Portal...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  function renderMainContent() {
    if (activeSection === 'accounts' && isAdmin) {
      return <UserAccountsPage />;
    }
    if (activeSection === 'settings' && isOperationalAdmin) {
      return <MeetSettingsPage onSettingsUpdated={loadSettings} />;
    }
    if (activeSection === 'athletics') {
      return isOperationalAdmin ? (
        <AdminDashboard onSettingsUpdated={loadSettings} />
      ) : (
        <MemberDashboard />
      );
    }
    if (activeSection === 'yoga') {
      return isOperationalAdmin ? <YogaAdminDashboard /> : <YogaMemberDashboard />;
    }
    return <LandingPage settings={settings} onSelectSection={handleNavigate} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      <Navbar
        settings={settings}
        activeSection={activeSection}
        onNavigate={handleNavigate}
      />

      <main className="flex-1 pb-16">{renderMainContent()}</main>

      <footer className="bg-slate-900 text-slate-400 py-6 border-t border-slate-800 text-xs text-center no-print">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            <span className="font-bold text-slate-200">National Institute of Technology Calicut</span> • All India Inter NIT Athletics & Yoga 2026-27
          </div>
          <div className="text-[11px] text-slate-500">
            Official Athletics & Yoga Portal for 32 National Institutes of Technology • Server-Side Validation Enforced
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
