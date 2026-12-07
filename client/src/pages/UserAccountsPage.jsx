import React, { useState, useEffect } from 'react';
import {
  Users, Shield, UserPlus, Search, RefreshCw, Key, Lock, Unlock,
  Eye, Edit3, Trash2, CheckCircle, AlertTriangle
} from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import AccountModal from '../components/AccountModal';
import PasswordRevealModal from '../components/PasswordRevealModal';
import ConfirmModal from '../components/ConfirmModal';

/**
 * Main Administrator ONLY:
 * User Accounts management (Member / Sub-admin creation, edit, deactivate, password lookup/reset, safe delete)
 * and Security Audit Log.
 */
export default function UserAccountsPage() {
  const [subTab, setSubTab] = useState('accounts'); // accounts | audit
  const [nits, setNits] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [revealTarget, setRevealTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingLoading, setDeletingLoading] = useState(false);

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (subTab === 'accounts') {
      loadAccounts();
    } else if (subTab === 'audit') {
      loadAuditLogs();
    }
  }, [subTab, roleFilter]);

  async function loadInitial() {
    setLoading(true);
    try {
      const [nitsRes, accRes] = await Promise.all([
        api.getNits(),
        api.getAccounts({ role: roleFilter, search })
      ]);
      if (nitsRes.success) setNits(nitsRes.nits || []);
      if (accRes.success) setAccounts(accRes.accounts || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadAccounts() {
    try {
      const res = await api.getAccounts({ role: roleFilter, search });
      if (res.success) setAccounts(res.accounts || []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadAuditLogs() {
    try {
      const res = await api.getAuditLogs({ limit: 150 });
      if (res.success) setAuditLogs(res.logs || []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleStatus(userId, currentStatus) {
    const nextStatus = currentStatus === 'active' ? 'inactive' : 'active';
    try {
      const res = await api.toggleAccountStatus(userId, nextStatus);
      if (res.success) {
        notifySuccess(res.message);
        await loadAccounts();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleResetPassword(userId) {
    try {
      const res = await api.resetAccountPassword(userId);
      if (res.success) {
        notifySuccess(`Password reset. New password: ${res.newPassword}`);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeletingLoading(true);
    try {
      const res = await api.deleteAccount(deleteTarget.id);
      if (res.success) {
        notifySuccess(res.message);
        setDeleteTarget(null);
        await loadAccounts();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingLoading(false);
    }
  }

  function notifySuccess(msg) {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 4000);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Banner */}
      <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-800">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
            MAIN ADMIN ACCESS ONLY • ALL INDIA INTER NIT ATHLETICS & YOGA 2026-27
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
            User Accounts & Security Console
          </h1>
          <p className="text-xs text-slate-300 mt-0.5">
            Create Member or Sub-admin credentials, edit accounts, retrieve Member passwords safely, and inspect the audit trail.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingAccount(null);
            setIsAccountModalOpen(true);
          }}
          className="px-4 py-2.5 bg-nitc-600 hover:bg-nitc-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          New User
        </button>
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

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setSubTab('accounts')}
          className={`flex items-center gap-2 px-4 py-2.5 border-b-2 ${
            subTab === 'accounts'
              ? 'border-nitc-600 text-nitc-700 font-bold bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>User Accounts ({accounts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`flex items-center gap-2 px-4 py-2.5 border-b-2 ${
            subTab === 'audit'
              ? 'border-nitc-600 text-nitc-700 font-bold bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Security Audit Log</span>
        </button>
      </div>

      {subTab === 'accounts' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Search Accounts (User ID, Name, NIT, Code, Email)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadAccounts()}
                  placeholder="e.g. nit_calicut, subadmin, NITC..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md pr-8 bg-white"
                />
                <Search onClick={loadAccounts} className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2 cursor-pointer" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter by Role</label>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="">All Roles (Members & Sub-admins)</option>
                <option value="member">NIT Members Only</option>
                <option value="sub_admin">Sub-admins Only</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Institute / Name</th>
                  <th className="py-2.5 px-4">Login User ID</th>
                  <th className="py-2.5 px-4">Contact Person / Email</th>
                  <th className="py-2.5 px-4 text-center">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan="6" className="py-8 text-center text-slate-400">Loading accounts...</td>
                  </tr>
                ) : accounts.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-8 text-center text-slate-500 italic">No matching accounts found.</td>
                  </tr>
                ) : (
                  accounts.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4"><StatusBadge type="role" value={acc.role} /></td>
                      <td className="py-3 px-4">
                        {acc.role === 'member' ? (
                          <>
                            <div className="font-bold text-slate-900">{acc.nit_short_name || acc.nit_name}</div>
                            <div className="text-[11px] text-slate-500 font-mono">{acc.nit_code}</div>
                          </>
                        ) : (
                          <>
                            <div className="font-bold text-slate-900">{acc.contact_person || acc.username}</div>
                            <div className="text-[11px] text-indigo-600 font-medium">Operational Sub-admin</div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-1 rounded border border-slate-200">
                          {acc.username}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800 font-medium">{acc.contact_person || 'Not specified'}</div>
                        <div className="text-[11px] text-slate-500">{acc.email || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-center"><StatusBadge type="account" value={acc.status} /></td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {acc.role === 'member' && (
                            <button
                              type="button"
                              onClick={() => setRevealTarget(acc)}
                              className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3 text-amber-600" />
                              Retrieve Pass
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAccount(acc);
                              setIsAccountModalOpen(true);
                            }}
                            className="p-1 text-slate-500 hover:text-nitc-600 rounded hover:bg-slate-100"
                            title="Edit Account"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetPassword(acc.id)}
                            className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100"
                            title="Reset Password"
                          >
                            <Key className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(acc.id, acc.status)}
                            className={`p-1 rounded ${
                              acc.status === 'active'
                                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={acc.status === 'active' ? 'Deactivate' : 'Activate'}
                          >
                            {acc.status === 'active' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(acc)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                            title="Delete Account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Security & Operational Audit Trail</h3>
              <p className="text-xs text-slate-500">Immutable record of administrative actions, password reveals, and registration updates.</p>
            </div>
            <button
              type="button"
              onClick={loadAuditLogs}
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg border border-slate-200 hover:bg-slate-50"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 uppercase font-bold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Timestamp (IST)</th>
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </td>
                    <td className="py-2 px-3 font-bold text-slate-900">{log.username} ({log.role})</td>
                    <td className="py-2 px-3 font-bold">{log.action}</td>
                    <td className="py-2 px-3 text-slate-600">{log.target_type}:{log.target_id || 'all'}</td>
                    <td className="py-2 px-3 font-sans text-slate-700">{JSON.stringify(log.details)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AccountModal
        isOpen={isAccountModalOpen}
        nits={nits}
        account={editingAccount}
        onClose={() => {
          setIsAccountModalOpen(false);
          setEditingAccount(null);
        }}
        onSuccess={(res) => {
          notifySuccess(res.message);
          loadAccounts();
        }}
      />

      <PasswordRevealModal
        isOpen={Boolean(revealTarget)}
        targetAccount={revealTarget}
        onClose={() => setRevealTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={`Delete Account "${deleteTarget?.username}"?`}
        message="Active sessions for this account will be revoked immediately. Participant records, registrations, and audit history will be preserved."
        confirmText="Delete Account"
        isDanger={true}
        loading={deletingLoading}
      />
    </div>
  );
}
