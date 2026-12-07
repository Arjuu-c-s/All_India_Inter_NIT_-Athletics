import React, { useState } from 'react';
import { Trophy, Lock, User, ArrowRight, AlertCircle, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function handleLogin(e) {
    if (e) e.preventDefault();
    if (!username || !password) return;

    setLoading(true);
    setError(null);

    try {
      await login(username, password);
    } catch (err) {
      setError(err.message || 'Login failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background geometric motif */}
      <div className="absolute inset-0 opacity-10 pointer-events-none">
        <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          <circle cx="20%" cy="50%" r="400" fill="none" stroke="#f59e0b" strokeWidth="2" />
          <circle cx="20%" cy="50%" r="430" fill="none" stroke="#f59e0b" strokeWidth="2" />
          <circle cx="20%" cy="50%" r="460" fill="none" stroke="#f59e0b" strokeWidth="2" />
          <circle cx="80%" cy="30%" r="500" fill="none" stroke="#3b82f6" strokeWidth="2" />
          <circle cx="80%" cy="30%" r="530" fill="none" stroke="#3b82f6" strokeWidth="2" />
        </svg>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        {/* Meet Logo, Shared Masthead & Title */}
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500 to-amber-600 mx-auto flex items-center justify-center shadow-lg shadow-amber-500/20 border border-amber-400/40">
            <Trophy className="w-9 h-9 text-white" />
          </div>
          <div className="mt-4 text-[11px] font-bold uppercase tracking-widest text-amber-400">
            NIT CALICUT
          </div>
          <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            All India Inter NIT Athletics &amp; Yoga 2026-27
          </h2>
          <div className="mt-1 text-xs font-semibold text-slate-300">
            February 9 to 11
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Official Registration Portal • Sports Council
          </p>
        </div>

        {/* Login Box */}
        <div className="mt-8 bg-white py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-100">
          <form className="space-y-4" onSubmit={handleLogin}>
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                User ID / Username
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or nit_calicut"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-nitc-500 pl-10"
                />
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-nitc-500 pl-10"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading || !username || !password}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-900 transition-colors disabled:opacity-50"
              >
                {loading ? 'Authenticating...' : 'Sign In to Portal'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Policy notice */}
          <div className="mt-5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-xs flex gap-2">
            <Info className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-800">Controlled Access:</span> Public self-registration is closed. Credentials for each participating NIT are created by the Meet Administrator and distributed directly.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
