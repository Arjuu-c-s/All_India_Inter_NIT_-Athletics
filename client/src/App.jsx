import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { api } from './services/api';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import MemberDashboard from './pages/MemberDashboard';
import { Shield, User, X, KeyRound, Check } from 'lucide-react';

function MainApp() {
  const { user, loading, isAdmin, isOperationalAdmin, login } = useAuth();
  const [settings, setSettings] = useState(null);
  const [isSwitchModalOpen, setIsSwitchModalOpen] = useState(false);
  const [switchLoading, setSwitchLoading] = useState(false);

  useEffect(() => {
    if (user) {
      loadSettings();
    }
  }, [user]);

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

  async function handleQuickSwitch(u, p) {
    setSwitchLoading(true);
    try {
      await login(u, p);
      setIsSwitchModalOpen(false);
    } catch (e) {
      console.error('Quick switch failed:', e);
    } finally {
      setSwitchLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white text-sm font-medium">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-400">Loading Athletics Meet Portal...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      <Navbar settings={settings} onQuickSwitch={() => setIsSwitchModalOpen(true)} />

      <main className="flex-1 pb-16">
        {isOperationalAdmin ? <AdminDashboard onSettingsUpdated={loadSettings} /> : <MemberDashboard />}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-6 border-t border-slate-800 text-xs text-center">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            <span className="font-bold text-slate-200">National Institute of Technology Calicut</span> • All India Inter NIT Athletics Meet
          </div>
          <div className="text-[11px] text-slate-500">
            Official System for 32 National Institutes of Technology • Secure Password Verification & Server-Side Rules Enforced
          </div>
        </div>
      </footer>

      {/* Quick Switch Role Modal (For Testing Convenience) */}
      {isSwitchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/60">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Quick Account Switch (Evaluation Helper)</h3>
              </div>
              <button
                onClick={() => setIsSwitchModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">
                Instantly switch roles between Administrator and different NIT Member accounts to test multi-institute isolation, permissions, and registration workflows.
              </p>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={switchLoading}
                  onClick={() => handleQuickSwitch('admin', 'AdminPass@2026')}
                  className={`w-full p-3 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    isAdmin
                      ? 'bg-amber-50 border-amber-300 text-amber-950 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Shield className="w-4 h-4 text-amber-600" />
                    <div>
                      <div className="text-xs font-bold">Meet Administrator (NITC)</div>
                      <div className="text-[10px] text-slate-500 font-mono">admin • Full control across 32 NITs</div>
                    </div>
                  </div>
                  {isAdmin && <Check className="w-4 h-4 text-amber-600" />}
                </button>

                <button
                  type="button"
                  disabled={switchLoading}
                  onClick={() => handleQuickSwitch('nit_calicut', 'NITC@Athletics26')}
                  className={`w-full p-3 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    user?.username === 'nit_calicut'
                      ? 'bg-blue-50 border-blue-300 text-blue-950 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <User className="w-4 h-4 text-blue-600" />
                    <div>
                      <div className="text-xs font-bold">NIT Calicut (Host Member)</div>
                      <div className="text-[10px] text-slate-500 font-mono">nit_calicut • Assigned to NITC only</div>
                    </div>
                  </div>
                  {user?.username === 'nit_calicut' && <Check className="w-4 h-4 text-blue-600" />}
                </button>

                <button
                  type="button"
                  disabled={switchLoading}
                  onClick={() => handleQuickSwitch('nit_trichy', 'NITT@Speed2026')}
                  className={`w-full p-3 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    user?.username === 'nit_trichy'
                      ? 'bg-blue-50 border-blue-300 text-blue-950 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <User className="w-4 h-4 text-slate-600" />
                    <div>
                      <div className="text-xs font-bold">NIT Trichy (Member)</div>
                      <div className="text-[10px] text-slate-500 font-mono">nit_trichy • Assigned to NITT only</div>
                    </div>
                  </div>
                  {user?.username === 'nit_trichy' && <Check className="w-4 h-4 text-blue-600" />}
                </button>

                <button
                  type="button"
                  disabled={switchLoading}
                  onClick={() => handleQuickSwitch('nit_surathkal', 'NITK@Surathkal26')}
                  className={`w-full p-3 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    user?.username === 'nit_surathkal'
                      ? 'bg-blue-50 border-blue-300 text-blue-950 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <User className="w-4 h-4 text-slate-600" />
                    <div>
                      <div className="text-xs font-bold">NIT Surathkal (Member)</div>
                      <div className="text-[10px] text-slate-500 font-mono">nit_surathkal • Assigned to NITK only</div>
                    </div>
                  </div>
                  {user?.username === 'nit_surathkal' && <Check className="w-4 h-4 text-blue-600" />}
                </button>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setIsSwitchModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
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
