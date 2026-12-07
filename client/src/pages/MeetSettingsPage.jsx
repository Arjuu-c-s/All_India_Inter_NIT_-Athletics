import React, { useState, useEffect } from 'react';
import {
  Settings, KeyRound, ShieldAlert, CheckCircle, AlertTriangle, Trash2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

/**
 * Global Meet Settings page (for Admin & Sub-admin):
 * - Does NOT contain the 4 Athletics limits (those live strictly inside Athletics).
 * - Admin Credentials & System Reset are rendered and permitted ONLY for Main Admin.
 */
export default function MeetSettingsPage({ onSettingsUpdated }) {
  const { user, isAdmin, updateSession } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [form, setForm] = useState({
    meetName: 'All India Inter NIT Athletics & Yoga 2026-27',
    meetYear: '2026-27',
    hostInstitute: 'National Institute of Technology Calicut',
    meetDates: 'February 9 to 11',
    meetVenue: '',
    registrationDeadline: '',
    isRegistrationOpen: true
  });

  // Main Admin login credentials state
  const [credForm, setCredForm] = useState({
    currentPassword: '',
    newUsername: user?.username || '',
    newPassword: '',
    confirmPassword: ''
  });
  const [credLoading, setCredLoading] = useState(false);
  const [credError, setCredError] = useState(null);
  const [credSuccess, setCredSuccess] = useState(null);

  // Main Admin fresh reset modal
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState(null);

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    if (user?.username && isAdmin) {
      setCredForm((prev) => ({ ...prev, newUsername: prev.newUsername || user.username }));
    }
  }, [user?.username, isAdmin]);

  async function loadSettings() {
    setLoading(true);
    try {
      const res = await api.getSettings();
      if (res.success && res.settings) {
        setForm({
          meetName: res.settings.meetName || 'All India Inter NIT Athletics & Yoga 2026-27',
          meetYear: res.settings.meetYear || '2026-27',
          hostInstitute: res.settings.hostInstitute || '',
          meetDates: res.settings.meetDates || '',
          meetVenue: res.settings.meetVenue || '',
          registrationDeadline: res.settings.registrationDeadline || '',
          isRegistrationOpen: res.settings.isRegistrationOpen
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveGlobalSettings(e) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const res = await api.updateSettings(form);
      if (res.success) {
        setSuccess(res.message || 'Global meet settings saved.');
        if (onSettingsUpdated) onSettingsUpdated();
        setTimeout(() => setSuccess(null), 4000);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpdateCredentials(e) {
    e.preventDefault();
    setCredError(null);
    setCredSuccess(null);

    if (credForm.newPassword && credForm.newPassword !== credForm.confirmPassword) {
      setCredError('New Password and Confirm Password do not match.');
      return;
    }

    setCredLoading(true);
    try {
      const res = await api.updateAdminCredentials({
        currentPassword: credForm.currentPassword,
        newUsername: credForm.newUsername,
        newPassword: credForm.newPassword || undefined
      });
      if (res.success) {
        updateSession(res.token, res.user);
        setCredSuccess(res.message || 'Administrator credentials updated successfully.');
        setCredForm({
          currentPassword: '',
          newUsername: res.user?.username || credForm.newUsername,
          newPassword: '',
          confirmPassword: ''
        });
      }
    } catch (err) {
      setCredError(err.message);
    } finally {
      setCredLoading(false);
    }
  }

  async function handleResetMeetFresh(e) {
    e.preventDefault();
    if (!resetPassword) return;
    setResetLoading(true);
    setResetError(null);
    try {
      const res = await api.resetMeetFresh(resetPassword);
      if (res.success) {
        setSuccess(res.message);
        setIsResetModalOpen(false);
        setResetPassword('');
        await loadSettings();
        if (onSettingsUpdated) onSettingsUpdated();
      }
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl border border-slate-800">
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
          GLOBAL MEET CONFIGURATION • ALL INDIA INTER NIT ATHLETICS & YOGA 2026-27
        </span>
        <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
          {isAdmin ? 'Meet Settings & Admin Credentials' : 'Meet Settings'}
        </h1>
        <p className="text-xs text-slate-300 mt-0.5">
          Manage global meet details and shared IST registration deadline. Sport-specific rules and quotas are configured inside Athletics and Yoga respectively.
        </p>
      </div>

      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Global Meet Settings Form */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
          <Settings className="w-5 h-5 text-nitc-600" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">General Meet & Shared Deadline Settings</h2>
            <p className="text-xs text-slate-500">Applies across Athletics and Yoga delegations in India Standard Time.</p>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading settings...</div>
        ) : (
          <form onSubmit={handleSaveGlobalSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Website / Meet Name
                </label>
                <input
                  type="text"
                  required
                  value={form.meetName}
                  onChange={(e) => setForm({ ...form, meetName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Meet Session
                </label>
                <input
                  type="text"
                  required
                  value={form.meetYear}
                  onChange={(e) => setForm({ ...form, meetYear: e.target.value })}
                  placeholder="e.g. 26-27"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Host Institute
                </label>
                <input
                  type="text"
                  required
                  value={form.hostInstitute}
                  onChange={(e) => setForm({ ...form, hostInstitute: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Meet Dates
                </label>
                <input
                  type="text"
                  value={form.meetDates}
                  onChange={(e) => setForm({ ...form, meetDates: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Venue
                </label>
                <input
                  type="text"
                  value={form.meetVenue}
                  onChange={(e) => setForm({ ...form, meetVenue: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            {/* Shared Deadline in IST */}
            <div className="p-4 bg-slate-900 text-white rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    Shared Registration Deadline (IST)
                  </span>
                  <p className="text-[11px] text-slate-300">Single registration deadline for both Athletics and Yoga.</p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isRegistrationOpen}
                    onChange={(e) => setForm({ ...form, isRegistrationOpen: e.target.checked })}
                    className="w-4 h-4 text-emerald-500 rounded"
                  />
                  <span className="text-xs font-bold text-slate-200">
                    {form.isRegistrationOpen ? 'Registration OPEN' : 'Registration CLOSED'}
                  </span>
                </label>
              </div>

              <div>
                <input
                  type="datetime-local"
                  required
                  value={
                    form.registrationDeadline
                      ? new Date(form.registrationDeadline).toISOString().slice(0, 16)
                      : ''
                  }
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setForm({ ...form, registrationDeadline: new Date(e.target.value).toISOString() });
                  }}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="submit"
                className="px-6 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm"
              >
                Save Global Meet Settings
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Main Admin Login Credentials */}
      {isAdmin && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <KeyRound className="w-5 h-5 text-nitc-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Admin Login Credentials</h2>
              <p className="text-xs text-slate-500">
                Change the Main Administrator User ID and/or Password. Current password verification is required.
              </p>
            </div>
          </div>

          {credError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{credError}</div>
          )}
          {credSuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">{credSuccess}</div>
          )}

          <form onSubmit={handleUpdateCredentials} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Current Admin Password *
                </label>
                <input
                  type="password"
                  required
                  value={credForm.currentPassword}
                  onChange={(e) => setCredForm({ ...credForm, currentPassword: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Admin User ID
                </label>
                <input
                  type="text"
                  required
                  value={credForm.newUsername}
                  onChange={(e) => setCredForm({ ...credForm, newUsername: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  New Password (Optional, min 8 chars)
                </label>
                <input
                  type="password"
                  value={credForm.newPassword}
                  onChange={(e) => setCredForm({ ...credForm, newPassword: e.target.value })}
                  placeholder="Leave blank to keep current"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={credForm.confirmPassword}
                  onChange={(e) => setCredForm({ ...credForm, confirmPassword: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="submit"
                disabled={credLoading || !credForm.currentPassword}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold"
              >
                {credLoading ? 'Updating...' : 'Update Admin Login Credentials'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Wipe Demo Data & Reset (MAIN ADMIN ONLY) */}
      {isAdmin && (
        <div className="p-5 rounded-xl bg-rose-50/70 border border-rose-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-rose-900">
                <ShieldAlert className="w-5 h-5 text-rose-600 flex-shrink-0" />
                <h4 className="text-sm font-bold">Wipe Demo Details & Start Website Fresh</h4>
              </div>
              <p className="text-xs text-rose-800 mt-1 max-w-xl">
                Deletes all test Athletics & Yoga athletes, event entries, Managers & Staff, Member/Sub-admin accounts, uploaded photos, and resets all 32 NITs to draft status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setResetPassword('');
                setResetError(null);
                setIsResetModalOpen(true);
              }}
              className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm flex items-center gap-1.5 flex-shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Wipe Demo Data & Reset
            </button>
          </div>
        </div>
      )}

      {isAdmin && isResetModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/60">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-rose-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-300" />
                <h3 className="font-bold text-sm">Confirm Fresh Meet Reset</h3>
              </div>
              <button onClick={() => setIsResetModalOpen(false)} className="text-rose-200 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleResetMeetFresh} className="p-6 space-y-4">
              <p className="text-xs text-rose-900 bg-rose-50 border border-rose-200 p-3 rounded-lg">
                This will wipe all Athletics & Yoga participants, event entries, Managers & Staff, photos, and Member/Sub-admin accounts. Main Admin, 32 NITs, and standard events remain.
              </p>
              <input
                type="password"
                required
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="Re-enter Admin password to confirm"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                autoFocus
              />
              {resetError && <p className="text-xs text-rose-700">{resetError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsResetModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs">Cancel</button>
                <button type="submit" disabled={resetLoading} className="px-4 py-2 bg-rose-600 text-white rounded-lg text-xs font-bold">
                  {resetLoading ? 'Wiping...' : 'Wipe & Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
