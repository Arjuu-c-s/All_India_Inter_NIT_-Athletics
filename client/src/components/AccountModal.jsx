import React, { useState, useEffect } from 'react';
import { UserPlus, UserCog, Key, RefreshCw, AlertCircle, X, ShieldCheck, User } from 'lucide-react';
import { api } from '../services/api';

export default function AccountModal({
  isOpen,
  onClose,
  nits = [],
  account = null, // null = Create New User, non-null = Edit Existing User
  onSuccess
}) {
  const isEdit = Boolean(account);

  const [role, setRole] = useState('member');
  const [username, setUsername] = useState('');
  const [nitId, setNitId] = useState('');
  const [nitCode, setNitCode] = useState('');
  const [status, setStatus] = useState('active');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [createdResult, setCreatedResult] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    if (account) {
      setRole(account.role || 'member');
      setUsername(account.username || '');
      setNitId(account.nit_id ? String(account.nit_id) : '');
      setNitCode(account.nit_code || '');
      setStatus(account.status || 'active');
      setPassword('');
      setEmail(account.email || '');
      setContactPerson(account.contact_person || '');
      setContactPhone(account.contact_phone || '');
    } else {
      setRole('member');
      setUsername('');
      setNitId('');
      setNitCode('');
      setStatus('active');
      setPassword('');
      setEmail('');
      setContactPerson('');
      setContactPhone('');
    }
    setError(null);
    setCreatedResult(null);
  }, [account, isOpen]);

  if (!isOpen) return null;

  function handleRoleChange(nextRole) {
    setRole(nextRole);
    setError(null);
    if (nextRole === 'sub_admin') {
      setNitId('');
      setNitCode('');
      if (!isEdit && (!username || username.startsWith('nit_'))) {
        setUsername('subadmin_');
      }
    }
  }

  function handleNitSelect(selectedId) {
    setNitId(selectedId);
    const chosen = nits.find((n) => String(n.id) === String(selectedId));
    if (chosen) {
      setNitCode(chosen.code || '');
      if (!isEdit) {
        const codeClean = (chosen.code || 'nit').toLowerCase().replace(/[^a-z0-9]/g, '');
        setUsername(`nit_${codeClean}`);
        if (!email) setEmail(`sports@${codeClean}.ac.in`);
      }
    } else {
      setNitCode('');
    }
  }

  function handleGeneratePassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let pass = '';
    for (let i = 0; i < 12; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(pass);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!username.trim()) return;
    if (role === 'member' && !nitId) {
      setError('Please assign one of the NITs for a Member account.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (isEdit) {
        const payload = {
          username: username.trim(),
          role,
          nitId: role === 'member' ? parseInt(nitId, 10) : null,
          nitCode: role === 'member' && nitCode.trim() ? nitCode.trim().toUpperCase() : undefined,
          status,
          email: email ? email.trim() : null,
          contactPerson: contactPerson ? contactPerson.trim() : null,
          contactPhone: contactPhone ? contactPhone.trim() : null,
          newPassword: password && password.trim() ? password.trim() : undefined
        };
        const res = await api.updateAccount(account.id, payload);
        if (res.success) {
          onSuccess(res);
          onClose();
        }
      } else {
        const payload = {
          username: username.trim(),
          role,
          nitId: role === 'member' ? parseInt(nitId, 10) : null,
          password: password && password.trim() ? password.trim() : undefined,
          email: email ? email.trim() : null,
          contactPerson: contactPerson ? contactPerson.trim() : null,
          contactPhone: contactPhone ? contactPhone.trim() : null
        };
        const res = await api.createAccount(payload);
        if (res.success) {
          setCreatedResult(res);
          onSuccess(res);
        }
      }
    } catch (err) {
      setError(err.message || `Failed to ${isEdit ? 'update' : 'create'} user account.`);
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setError(null);
    setCreatedResult(null);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 backdrop-blur-md pt-10 bg-slate-900/60 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-h-[90vh] flex flex-col max-w-md w-full border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            {isEdit ? (
              <UserCog className="w-5 h-5 text-amber-400" />
            ) : (
              <UserPlus className="w-5 h-5 text-amber-400" />
            )}
            <h3 className="font-semibold text-base">
              {isEdit ? `Edit User Account: ${account.username}` : 'Create New User Account'}
            </h3>
          </div>
          <button onClick={handleClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {createdResult ? (
            <div className="space-y-4">
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-lg flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>
                  {createdResult.account.role === 'sub_admin'
                    ? 'Sub-admin account created successfully.'
                    : 'NIT Member account created and encrypted credentials stored.'}
                </span>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div>
                  <span className="text-slate-500 font-medium">Account Role:</span>
                  <p className="font-bold text-slate-900 text-sm uppercase">
                    {createdResult.account.role === 'sub_admin' ? 'Sub-admin' : 'NIT Member'}
                  </p>
                </div>
                {createdResult.account.nitName && (
                  <div>
                    <span className="text-slate-500 font-medium">Assigned NIT:</span>
                    <p className="font-bold text-slate-900 text-sm">{createdResult.account.nitName}</p>
                  </div>
                )}
                <div>
                  <span className="text-slate-500 font-medium">User ID / Username:</span>
                  <p className="font-mono font-bold text-slate-900 text-sm">{createdResult.account.username}</p>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">Initial Password (share securely):</span>
                  <div className="mt-1 p-2 bg-white rounded border border-slate-300 font-mono font-bold text-slate-900 text-sm tracking-wider">
                    {createdResult.account.initialPassword}
                  </div>
                </div>
              </div>

              {createdResult.account.role === 'member' && (
                <p className="text-[11px] text-slate-500 italic">
                  * You can look up or reset this Member password anytime from the User Accounts table after re-authenticating.
                </p>
              )}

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
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Account Role Selector */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
                  Account Type / Role *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleRoleChange('member')}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      role === 'member'
                        ? 'bg-blue-50 border-blue-500 text-blue-950 ring-1 ring-blue-500'
                        : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <User className="w-3.5 h-3.5 text-blue-600" />
                      NIT Member
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Manages one assigned NIT</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRoleChange('sub_admin')}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      role === 'sub_admin'
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-950 ring-1 ring-indigo-500'
                        : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                      Sub-admin
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Operational meet access</div>
                  </button>
                </div>
              </div>

              {/* NIT Assignment (Member only) */}
              {role === 'member' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                      Assigned National Institute of Technology *
                    </label>
                    <select
                      required
                      value={nitId}
                      onChange={(e) => handleNitSelect(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-nitc-500"
                    >
                      <option value="">-- Select one of the 32 NITs --</option>
                      {nits.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name} ({n.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  {isEdit && nitId && (
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                        Institute Code
                      </label>
                      <input
                        type="text"
                        value={nitCode}
                        onChange={(e) => setNitCode(e.target.value.toUpperCase())}
                        placeholder="e.g. NITC"
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-nitc-500"
                      />
                    </div>
                  )}
                </>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                  User ID / Login Username *
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={role === 'sub_admin' ? 'e.g. subadmin_ops' : 'e.g. nit_calicut'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-nitc-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                    {isEdit ? 'New Password (leave blank to keep current)' : 'Password (or blank to auto-generate)'}
                  </label>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="text-[11px] text-nitc-600 hover:underline flex items-center gap-1 font-semibold"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isEdit ? 'Enter only if resetting password' : 'Enter custom password or click Generate'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-nitc-500"
                  />
                  <Key className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                </div>
              </div>

              {isEdit && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                    Account Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                  >
                    <option value="active">Active (Can Sign In)</option>
                    <option value="inactive">Inactive (Suspended / Sessions Revoked)</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {role === 'sub_admin' ? 'Full Name *' : 'Contact Person'}
                  </label>
                  <input
                    type="text"
                    required={role === 'sub_admin'}
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder={role === 'sub_admin' ? 'e.g. Meet Referee' : 'e.g. Sports Officer'}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="sports@nit.ac.in"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone (Optional)</label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="e.g. +91 9876543210"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !username.trim() || (role === 'member' && !nitId)}
                  className="px-5 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                >
                  {loading
                    ? isEdit
                      ? 'Saving Changes...'
                      : 'Creating...'
                    : isEdit
                    ? 'Save Account Changes'
                    : 'Create User'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
