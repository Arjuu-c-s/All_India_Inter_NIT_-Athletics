import React, { useState } from 'react';
import { ShieldCheck, Eye, EyeOff, Copy, Check, Lock, AlertTriangle, X } from 'lucide-react';
import { api } from '../services/api';

export default function PasswordRevealModal({ isOpen, onClose, targetAccount }) {
  const [adminPassword, setAdminPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [revealedData, setRevealedData] = useState(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen || !targetAccount) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!adminPassword) return;

    setLoading(true);
    setError(null);

    try {
      const res = await api.reauthRevealPassword(adminPassword, targetAccount.id);
      if (res.success) {
        setRevealedData(res);
      }
    } catch (err) {
      setError(err.message || 'Failed to authenticate and reveal password.');
    } finally {
      setLoading(false);
    }
  }

  function handleCopy() {
    if (revealedData?.revealedPassword) {
      navigator.clipboard.writeText(revealedData.revealedPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }

  function handleClose() {
    setAdminPassword('');
    setError(null);
    setRevealedData(null);
    setCopied(false);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 backdrop-blur-md pt-10 bg-slate-900/60 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-xl shadow-2xl max-h-[90vh] flex flex-col max-w-md w-full border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <h3 className="font-semibold text-base">NIT Credential Lookup</h3>
          </div>
          <button
            onClick={handleClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {!revealedData ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Security Re-Authentication Required</p>
                  <p className="mt-0.5 text-amber-800">
                    To reveal credentials for <span className="font-bold">{targetAccount.nit_short_name || targetAccount.username}</span>,
                    please re-enter your administrator password. This action will be audited.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                  Target NIT Account
                </label>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-800 flex justify-between items-center">
                  <span>{targetAccount.nit_name || targetAccount.username}</span>
                  <span className="font-mono text-xs px-2 py-0.5 bg-slate-200 rounded text-slate-700 font-bold">
                    {targetAccount.username}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                  Your Admin Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Enter current admin password"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-nitc-500 pr-10"
                    autoFocus
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !adminPassword}
                  className="px-4 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
                >
                  {loading ? 'Verifying...' : 'Verify & Reveal'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>Identity verified. Decrypted credentials ready for manual transmission.</span>
              </div>

              <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-xs font-medium text-slate-500">Institute</span>
                  <p className="text-sm font-bold text-slate-900">{revealedData.nitName}</p>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500">User ID</span>
                  <p className="text-sm font-mono font-bold text-slate-900">{revealedData.username}</p>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500">Current Password</span>
                  <div className="mt-1 flex items-center justify-between p-2.5 bg-white border border-slate-300 rounded-lg">
                    <span className="font-mono text-base font-bold text-slate-900 tracking-wider">
                      {revealedData.revealedPassword}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-nitc-50 hover:bg-nitc-100 text-nitc-700 rounded text-xs font-semibold border border-nitc-200 transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 italic">
                * Note: This password reveal event has been logged in the meet audit record. Passwords are never included in logs or exports.
              </p>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
