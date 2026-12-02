import React, { useState, useEffect } from 'react';
import {
  Users, Trophy, Award, Settings, FileText, Shield, FileSpreadsheet,
  Plus, Search, RefreshCw, Key, Lock, Unlock, Eye, Download, CheckCircle,
  AlertTriangle, Edit3, Trash2, ShieldAlert, BadgeCheck, UserPlus, KeyRound
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import PasswordRevealModal from '../components/PasswordRevealModal';
import ChessNumberModal from '../components/ChessNumberModal';
import EventModal from '../components/EventModal';
import AccountModal from '../components/AccountModal';
import ParticipantModal from '../components/ParticipantModal';
import ParticipantAvatar from '../components/ParticipantAvatar';
import ConfirmModal from '../components/ConfirmModal';

export default function AdminDashboard({ onSettingsUpdated }) {
  const { user, isAdmin, updateSession } = useAuth();

  // Tabs: overview, accounts (Admin), events, participants, idcards, reports, settings (Admin), audit (Admin)
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [nits, setNits] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [events, setEvents] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [settings, setSettings] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // User accounts search/filter (Admin only)
  const [accountSearch, setAccountSearch] = useState('');
  const [accountRoleFilter, setAccountRoleFilter] = useState('');
  const [editingAccount, setEditingAccount] = useState(null);
  const [deleteAccountTarget, setDeleteAccountTarget] = useState(null);
  const [deletingAccountLoading, setDeletingAccountLoading] = useState(false);

  // Modals state
  const [revealModalTarget, setRevealModalTarget] = useState(null);
  const [bibModalTarget, setBibModalTarget] = useState(null); // null = bulk mode
  const [isBibModalOpen, setIsBibModalOpen] = useState(false);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deleteEventTarget, setDeleteEventTarget] = useState(null);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isParticipantModalOpen, setIsParticipantModalOpen] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState(null);
  const [targetNitForParticipant, setTargetNitForParticipant] = useState(null);
  const [deleteParticipantTarget, setDeleteParticipantTarget] = useState(null);

  // Fresh reset modal (Main Admin only)
  const [isResetFreshModalOpen, setIsResetFreshModalOpen] = useState(false);
  const [resetAdminPassword, setResetAdminPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState(null);

  // Unlock / Reopen registration state
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
  const [unlockTargetNit, setUnlockTargetNit] = useState(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [unlockError, setUnlockError] = useState(null);

  // Filters for participants tab
  const [partSearch, setPartSearch] = useState('');
  const [partNitFilter, setPartNitFilter] = useState('');
  const [partCategoryFilter, setPartCategoryFilter] = useState('');
  const [partBibFilter, setPartBibFilter] = useState('');

  // ID Cards tab state
  const [selectedIdCardNit, setSelectedIdCardNit] = useState('');
  const [idCardData, setIdCardData] = useState(null);
  const [idCardSearch, setIdCardSearch] = useState('');
  const [idCardLoading, setIdCardLoading] = useState(false);

  // Reports state
  const [selectedReportEvent, setSelectedReportEvent] = useState('');
  const [eventReportData, setEventReportData] = useState(null);
  const [selectedReportNit, setSelectedReportNit] = useState('');
  const [nitReportData, setNitReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState({
    meetName: '',
    meetYear: '2026',
    hostInstitute: '',
    meetDates: '',
    meetVenue: '',
    registrationDeadline: '',
    isRegistrationOpen: true,
    relayRosterSize: 4,
    relayReserveSlots: 2,
    maxIndividualPerNit: 2,
    maxNonRelayPerCandidate: 3
  });

  // Admin Login Credentials state (Main Admin only)
  const [credForm, setCredForm] = useState({
    currentPassword: '',
    newUsername: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [credLoading, setCredLoading] = useState(false);
  const [credError, setCredError] = useState(null);
  const [credSuccess, setCredSuccess] = useState(null);

  useEffect(() => {
    loadAllData();
  }, [isAdmin]);

  useEffect(() => {
    if (user?.username && isAdmin) {
      setCredForm((prev) => ({ ...prev, newUsername: prev.newUsername || user.username }));
    }
  }, [user?.username, isAdmin]);

  async function loadAllData() {
    setLoading(true);
    setError(null);
    try {
      const baseRequests = [
        api.getStats(),
        api.getNits(),
        api.getEvents(),
        api.getSettings()
      ];

      if (isAdmin) {
        baseRequests.push(api.getAccounts({ role: accountRoleFilter, search: accountSearch }));
      }

      const [statsRes, nitsRes, evRes, setRes, accRes] = await Promise.all(baseRequests);

      if (statsRes.success) setStats(statsRes.stats);
      if (nitsRes.success) {
        setNits(nitsRes.nits);
        if (nitsRes.nits?.length > 0) {
          setSelectedReportNit((prev) => prev || nitsRes.nits[0].id);
          setSelectedIdCardNit((prev) => prev || nitsRes.nits[0].id);
        }
      }
      if (evRes.success) {
        setEvents(evRes.events);
        if (evRes.events.length > 0) {
          setSelectedReportEvent((prev) => prev || evRes.events[0].id);
        }
      }
      if (setRes.success && setRes.settings) {
        setSettings(setRes.settings);
        setSettingsForm({
          meetName: setRes.settings.meetName || '',
          meetYear: setRes.settings.meetYear || '2026',
          hostInstitute: setRes.settings.hostInstitute || '',
          meetDates: setRes.settings.meetDates || '',
          meetVenue: setRes.settings.meetVenue || '',
          registrationDeadline: setRes.settings.registrationDeadline || '',
          isRegistrationOpen: setRes.settings.isRegistrationOpen,
          relayRosterSize: setRes.settings.relayRosterSize || 4,
          relayReserveSlots: setRes.settings.relayReserveSlots || 2,
          maxIndividualPerNit: setRes.settings.maxIndividualPerNit || 2,
          maxNonRelayPerCandidate: setRes.settings.maxNonRelayPerCandidate || 3
        });
      }
      if (accRes && accRes.success) {
        setAccounts(accRes.accounts);
      }

      loadParticipants();
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }

  async function loadAccounts() {
    if (!isAdmin) return;
    try {
      const accRes = await api.getAccounts({
        role: accountRoleFilter,
        search: accountSearch
      });
      if (accRes.success) setAccounts(accRes.accounts);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadParticipants() {
    try {
      const res = await api.getParticipants({
        search: partSearch,
        nitId: partNitFilter,
        category: partCategoryFilter,
        bibStatus: partBibFilter
      });
      if (res.success) {
        setParticipants(res.participants);
      }
    } catch (err) {
      console.error('Failed to load participants:', err);
    }
  }

  async function loadAuditLogs() {
    if (!isAdmin) return;
    try {
      const res = await api.getAuditLogs({ limit: 150 });
      if (res.success) {
        setAuditLogs(res.logs);
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    }
  }

  async function loadIdCardRoster(nitId) {
    if (!nitId) return;
    setIdCardLoading(true);
    try {
      const res = await api.getInstituteReport(nitId);
      if (res.success) {
        setIdCardData(res);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIdCardLoading(false);
    }
  }

  async function handleToggleAccount(userId, currentStatus) {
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

  async function handleConfirmDeleteAccount() {
    if (!deleteAccountTarget) return;
    setDeletingAccountLoading(true);
    try {
      const res = await api.deleteAccount(deleteAccountTarget.id);
      if (res.success) {
        notifySuccess(res.message);
        setDeleteAccountTarget(null);
        await loadAccounts();
        await loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingAccountLoading(false);
    }
  }

  async function handleConfirmDeleteEvent() {
    if (!deleteEventTarget) return;
    try {
      const res = await api.deleteEvent(deleteEventTarget.id);
      if (res.success) {
        notifySuccess(res.message);
        setDeleteEventTarget(null);
        await loadAllData();
      }
    } catch (err) {
      setError(err.message);
      setDeleteEventTarget(null);
    }
  }

  async function handleConfirmDeleteParticipant() {
    if (!deleteParticipantTarget) return;
    try {
      const res = await api.deleteParticipant(deleteParticipantTarget.id);
      if (res.success) {
        notifySuccess(res.message);
        setDeleteParticipantTarget(null);
        await loadParticipants();
        await loadAllData();
      }
    } catch (err) {
      setError(err.message);
      setDeleteParticipantTarget(null);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.updateSettings(settingsForm);
      if (res.success) {
        notifySuccess(res.message);
        const setRes = await api.getSettings();
        if (setRes.success) setSettings(setRes.settings);
        await loadParticipants();
        if (onSettingsUpdated) onSettingsUpdated();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpdateAdminCredentials(e) {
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
        notifySuccess('Administrator login credentials updated.');
        setCredForm({
          currentPassword: '',
          newUsername: res.user?.username || credForm.newUsername,
          newPassword: '',
          confirmPassword: ''
        });
      }
    } catch (err) {
      setCredError(err.message || 'Failed to update administrator credentials.');
    } finally {
      setCredLoading(false);
    }
  }

  async function handleUnlockRegistration(e) {
    e.preventDefault();
    if (!unlockTargetNit) return;
    setUnlockLoading(true);
    setUnlockError(null);
    try {
      const res = await api.unlockRegistration(
        unlockTargetNit.nitId,
        unlockReason || 'Reopened by Meet Admin for corrections'
      );
      if (res.success) {
        notifySuccess(res.message);
        setIsUnlockModalOpen(false);
        setUnlockTargetNit(null);
        setUnlockReason('');
        await loadAllData();
      }
    } catch (err) {
      setUnlockError(err.message || 'Failed to unlock registration.');
    } finally {
      setUnlockLoading(false);
    }
  }

  async function handleResetMeetFresh(e) {
    e.preventDefault();
    if (!resetAdminPassword) return;

    setResetLoading(true);
    setResetError(null);
    try {
      const res = await api.resetMeetFresh(resetAdminPassword);
      if (res.success) {
        notifySuccess(res.message);
        setIsResetFreshModalOpen(false);
        setResetAdminPassword('');
        await loadAllData();
      }
    } catch (err) {
      setResetError(err.message || 'Failed to reset database.');
    } finally {
      setResetLoading(false);
    }
  }

  async function loadEventReport(eventId) {
    if (!eventId) return;
    setReportLoading(true);
    try {
      const res = await api.getEventReport(eventId);
      if (res.success) {
        setEventReportData(res);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setReportLoading(false);
    }
  }

  async function loadNitReport(nitId) {
    if (!nitId) return;
    setReportLoading(true);
    try {
      const res = await api.getInstituteReport(nitId);
      if (res.success) {
        setNitReportData(res);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setReportLoading(false);
    }
  }

  async function handleDownloadEventPdf() {
    if (!selectedReportEvent) return;
    try {
      const blob = await api.downloadEventPdf(selectedReportEvent);
      downloadBlob(blob, `Event_${selectedReportEvent}_StartList.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadAllEventsExcel() {
    try {
      const blob = await api.downloadAllEventsExcel();
      downloadBlob(blob, 'InterNIT_Event_Wise_StartLists.xlsx');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadNitPdf() {
    if (!selectedReportNit) return;
    try {
      const blob = await api.downloadInstitutePdf(selectedReportNit);
      const chosenNit = nits.find((n) => String(n.id) === String(selectedReportNit));
      const code = chosenNit ? chosenNit.code : 'NIT';
      downloadBlob(blob, `${code}_Athletics_Entry_List.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadAllInstitutesExcel() {
    try {
      const blob = await api.downloadAllInstitutesExcel();
      downloadBlob(blob, 'InterNIT_Institute_Wise_Rosters.xlsx');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadParticipantExcel() {
    try {
      const blob = await api.downloadParticipantExcel();
      downloadBlob(blob, 'InterNIT_Athletics_Participants.xlsx');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadInstituteIdCardsPdf(nitId) {
    if (!nitId) return;
    try {
      const blob = await api.downloadInstituteIdCardsPdf(nitId);
      const chosenNit = nits.find((n) => String(n.id) === String(nitId));
      const code = chosenNit ? chosenNit.code : 'NIT';
      downloadBlob(blob, `${code}_Temporary_ID_Cards.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadSingleIdCardPdf(participant) {
    try {
      const blob = await api.downloadParticipantIdCardPdf(participant.id);
      const safeName = (participant.name || 'Athlete').replace(/[^a-zA-Z0-9]/g, '_');
      downloadBlob(blob, `Temp_ID_Card_${safeName}_${participant.id}.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  function downloadBlob(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }

  function notifySuccess(msg) {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(null), 4000);
  }

  // Refresh participants when filter changes
  useEffect(() => {
    loadParticipants();
  }, [partNitFilter, partCategoryFilter, partBibFilter]);

  // Refresh accounts on filter change
  useEffect(() => {
    if (isAdmin && activeTab === 'accounts') {
      loadAccounts();
    }
  }, [accountRoleFilter, activeTab]);

  // Load ID card roster when ID Cards tab or selected NIT changes
  useEffect(() => {
    if (activeTab === 'idcards' && selectedIdCardNit) {
      loadIdCardRoster(selectedIdCardNit);
    }
  }, [activeTab, selectedIdCardNit]);

  // Load report data on selection change
  useEffect(() => {
    if (activeTab === 'reports') {
      if (selectedReportEvent) loadEventReport(selectedReportEvent);
      if (selectedReportNit) loadNitReport(selectedReportNit);
    }
    if (activeTab === 'audit' && isAdmin) {
      loadAuditLogs();
    }
  }, [activeTab, selectedReportEvent, selectedReportNit, isAdmin]);

  const dynamicMaxNonRelay = settings?.maxNonRelayPerCandidate ?? 3;
  const dynamicMaxPerNit = settings?.maxIndividualPerNit ?? 2;

  const tabs = [
    { id: 'overview', label: 'Overview & Stats', icon: Trophy },
    ...(isAdmin ? [{ id: 'accounts', label: 'User Accounts', icon: Users, badge: accounts.length }] : []),
    { id: 'events', label: 'Events Management', icon: Award, badge: events.length },
    { id: 'participants', label: 'Participant Directory & Bib Numbers', icon: Users, badge: stats?.totalAthletes },
    { id: 'idcards', label: 'Temporary ID Cards', icon: BadgeCheck },
    { id: 'reports', label: 'PDF & Excel Reports', icon: FileText },
    ...(isAdmin ? [{ id: 'settings', label: 'Meet Settings & Credentials', icon: Settings }] : []),
    ...(isAdmin ? [{ id: 'audit', label: 'Security Audit Log', icon: Shield }] : [])
  ];

  const filteredIdCardParticipants = (idCardData?.participants || []).filter((p) => {
    if (!idCardSearch.trim()) return true;
    const term = idCardSearch.trim().toLowerCase();
    return (
      (p.name || '').toLowerCase().includes(term) ||
      (p.chess_number || '').toLowerCase().includes(term) ||
      (p.athlete_id || '').toLowerCase().includes(term)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
              {isAdmin ? 'MEET ADMINISTRATOR CONTROL CENTER' : 'SUB-ADMIN OPERATIONS PORTAL'}
            </span>
            <span className="text-slate-400 text-xs">Host: NIT Calicut</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
            {settings?.meetName || 'All India Inter NIT Athletics Meet'}
            {settings?.meetYear && !String(settings?.meetName || '').includes(settings.meetYear)
              ? ` (${settings.meetYear})`
              : ''}
          </h1>
          <p className="text-xs text-slate-300 mt-0.5">
            Manage the 32 participating NITs, athletic events, Bib Numbers, temporary ID cards, registrations, and official reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingAccount(null);
                setIsAccountModalOpen(true);
              }}
              className="px-3.5 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              New User
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setBibModalTarget(null);
              setIsBibModalOpen(true);
            }}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
          >
            <Award className="w-4 h-4" />
            Allocate Bib Numbers
          </button>
          <button
            type="button"
            onClick={handleDownloadParticipantExcel}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Export Participant Excel
          </button>
        </div>
      </div>

      {/* Notifications */}
      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2 shadow-sm animate-in fade-in duration-200">
          <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-medium flex items-center gap-2 shadow-sm">
          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 overflow-x-auto gap-2 text-xs font-semibold">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 border-b-2 whitespace-nowrap transition-colors ${
                isActive
                  ? 'border-nitc-600 text-nitc-700 font-bold bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-nitc-600' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    isActive ? 'bg-nitc-100 text-nitc-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & STATS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Participating NITs</span>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalNits} / 32</div>
                <div className="text-[11px] text-emerald-600 mt-1 font-medium">{stats.submittedNits} Submitted Final</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Athletes</span>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalAthletes}</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Men: {stats.maleAthletes} | Women: {stats.femaleAthletes}
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Bib Numbers</span>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.assignedBibs ?? stats.assignedChess}</div>
                <div className="text-[11px] text-amber-600 mt-1 font-semibold">
                  {stats.unassignedBibs ?? stats.unassignedChess} Unassigned
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Athletics Events</span>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalEvents}</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Max {dynamicMaxNonRelay} non-relay / candidate
                </div>
              </div>
            </div>
          )}

          {/* Quick status summary table of all 32 NITs (State & Word Doc columns removed) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">National Institutes of Technology (32 Institutes)</h3>
                <p className="text-xs text-slate-500">Live delegation entry status across India</p>
              </div>
              <button
                type="button"
                onClick={loadAllData}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
                title="Refresh Data"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto max-h-[500px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 uppercase font-bold sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Institute Name</th>
                    <th className="py-2.5 px-4 text-center">Athletes</th>
                    <th className="py-2.5 px-4 text-center">Account User ID</th>
                    <th className="py-2.5 px-4 text-center">Registration Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {nits.map((nit) => {
                    const acc = isAdmin ? accounts.find((a) => a.nit_id === nit.id) : null;
                    const displayUsername = acc?.username || nit.username;
                    return (
                      <tr key={nit.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{nit.code}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{nit.name}</td>
                        <td className="py-2.5 px-4 text-center font-bold">
                          {nit.participant_count > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                              {nit.participant_count}
                            </span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          {displayUsername ? (
                            <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {displayUsername}
                            </span>
                          ) : isAdmin ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAccount(null);
                                setIsAccountModalOpen(true);
                              }}
                              className="text-[11px] text-nitc-600 hover:underline font-semibold"
                            >
                              + New User
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px]">Unassigned</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <StatusBadge type="submission" value={nit.submission_status} />
                          {nit.submission_status === 'submitted' && (
                            <button
                              type="button"
                              onClick={() => {
                                setUnlockTargetNit({ nitId: nit.id, nitName: nit.name });
                                setUnlockReason('');
                                setUnlockError(null);
                                setIsUnlockModalOpen(true);
                              }}
                              className="ml-2 px-2 py-0.5 text-[10px] font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded transition-colors inline-flex items-center gap-1"
                              title="Reopen registration for corrections"
                            >
                              <Unlock className="w-3 h-3" /> Reopen
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USER ACCOUNTS & SECURITY (MAIN ADMIN ONLY) */}
      {isAdmin && activeTab === 'accounts' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden space-y-4 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">User Accounts & Roles Management</h3>
              <p className="text-xs text-slate-500">
                Create NIT Member or Sub-admin accounts, search & edit details, retrieve encrypted Member passwords, deactivate access, or remove accounts safely.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingAccount(null);
                setIsAccountModalOpen(true);
              }}
              className="px-3.5 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors self-start sm:self-auto"
            >
              <UserPlus className="w-4 h-4" />
              New User
            </button>
          </div>

          {/* Search & Role Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Search Accounts (User ID, Name, NIT, Code, Email)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadAccounts()}
                  placeholder="e.g. nit_calicut, subadmin, NITC..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md pr-8 bg-white"
                />
                <Search
                  onClick={loadAccounts}
                  className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter by Role</label>
              <select
                value={accountRoleFilter}
                onChange={(e) => setAccountRoleFilter(e.target.value)}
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
                  <th className="py-2.5 px-4 text-center">Account Status</th>
                  <th className="py-2.5 px-4 text-center">Delegation State</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {accounts.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-slate-500 italic">
                      No matching accounts found.
                    </td>
                  </tr>
                ) : (
                  accounts.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <StatusBadge type="role" value={acc.role} />
                      </td>
                      <td className="py-3 px-4">
                        {acc.role === 'member' ? (
                          <>
                            <div className="font-bold text-slate-900">{acc.nit_short_name || acc.nit_name}</div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {acc.nit_code} • {acc.participant_count || 0} athlete(s)
                            </div>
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
                      <td className="py-3 px-4 text-center">
                        <StatusBadge type="account" value={acc.status} />
                      </td>
                      <td className="py-3 px-4 text-center">
                        {acc.role === 'member' ? (
                          <StatusBadge type="submission" value={acc.submission_status} />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Reveal Password with Admin Re-Auth (Member accounts only) */}
                          {acc.role === 'member' && (
                            <button
                              type="button"
                              onClick={() => setRevealModalTarget(acc)}
                              className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors flex items-center gap-1"
                              title="Requires Admin re-authentication to decrypt and reveal password"
                            >
                              <Eye className="w-3 h-3 text-amber-600" />
                              Retrieve Pass
                            </button>
                          )}

                          {/* Edit Account */}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAccount(acc);
                              setIsAccountModalOpen(true);
                            }}
                            className="p-1 text-slate-500 hover:text-nitc-600 rounded hover:bg-slate-100"
                            title="Edit Account Details"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {/* Reset Password */}
                          <button
                            type="button"
                            onClick={() => handleResetPassword(acc.id)}
                            className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100"
                            title="Reset Password"
                          >
                            <Key className="w-3.5 h-3.5" />
                          </button>

                          {/* Toggle Active/Inactive */}
                          <button
                            type="button"
                            onClick={() => handleToggleAccount(acc.id, acc.status)}
                            className={`p-1 rounded ${
                              acc.status === 'active'
                                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={acc.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
                          >
                            {acc.status === 'active' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                          </button>

                          {/* Reopen Submitted Registration */}
                          {acc.role === 'member' && acc.submission_status === 'submitted' && (
                            <button
                              type="button"
                              onClick={() => {
                                setUnlockTargetNit({
                                  nitId: acc.nit_id,
                                  nitName: acc.nit_name || acc.nit_short_name || acc.username
                                });
                                setUnlockReason('');
                                setUnlockError(null);
                                setIsUnlockModalOpen(true);
                              }}
                              className="p-1 text-amber-500 hover:text-amber-800 rounded hover:bg-amber-50"
                              title="Reopen submitted registration for corrections"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Delete Account */}
                          <button
                            type="button"
                            onClick={() => setDeleteAccountTarget(acc)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                            title="Delete Account (Preserves participant records & audit logs)"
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
      )}

      {/* TAB 3: EVENTS MANAGEMENT */}
      {activeTab === 'events' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">All India Inter NIT Athletics Events</h3>
              <p className="text-xs text-slate-500">
                Displayed in canonical athletics order. 3000m & 100m Hurdles are Women-only; 10000m & 110m Hurdles are Men-only.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingEvent(null);
                setIsEventModalOpen(true);
              }}
              className="px-3.5 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              Add Event
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Order</th>
                  <th className="py-2.5 px-4">Event Name</th>
                  <th className="py-2.5 px-4 text-center">Category</th>
                  <th className="py-2.5 px-4 text-center">Type</th>
                  <th className="py-2.5 px-4">Technical Rules / Notes</th>
                  <th className="py-2.5 px-4 text-center">Registered Entries</th>
                  <th className="py-2.5 px-4 text-center">Participating NITs</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {events.map((ev, idx) => (
                  <tr key={ev.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{ev.name}</td>
                    <td className="py-2.5 px-4 text-center">
                      <StatusBadge type="gender" value={ev.category} />
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <StatusBadge type="event_type" value={ev.type} />
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">{ev.notes || 'Standard IAAF / AFI rules apply'}</td>
                    <td className="py-2.5 px-4 text-center font-bold text-slate-900">
                      {ev.registered_count || 0}
                    </td>
                    <td className="py-2.5 px-4 text-center font-bold text-slate-700">
                      {ev.participating_nits_count || 0}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvent(ev);
                            setIsEventModalOpen(true);
                          }}
                          className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100"
                          title="Edit Event"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteEventTarget(ev)}
                          disabled={(ev.registered_count || 0) > 0}
                          className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 rounded hover:bg-rose-50"
                          title={
                            (ev.registered_count || 0) > 0
                              ? 'Cannot delete an event with active registrations'
                              : 'Delete Event'
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PARTICIPANTS & BIB NUMBERS */}
      {activeTab === 'participants' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Meet Participants & Bib Numbers Directory</h3>
              <p className="text-xs text-slate-500">
                Search athletes, view registrations, allocate unique Bib Numbers, or edit candidate entries.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {partNitFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingParticipant(null);
                    setTargetNitForParticipant(parseInt(partNitFilter, 10));
                    setIsParticipantModalOpen(true);
                  }}
                  className="px-3.5 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add Athlete to NIT
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setBibModalTarget(null);
                  setIsBibModalOpen(true);
                }}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <Award className="w-4 h-4" />
                Auto-Allocate Bib Numbers
              </button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Search Athlete / Bib No.</label>
              <div className="relative">
                <input
                  type="text"
                  value={partSearch}
                  onChange={(e) => setPartSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadParticipants()}
                  placeholder="e.g. Rahul or NITC-101"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md pr-8 bg-white"
                />
                <Search
                  onClick={loadParticipants}
                  className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter by Institute</label>
              <select
                value={partNitFilter}
                onChange={(e) => setPartNitFilter(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="">All 32 Institutes</option>
                {nits.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.short_name} ({n.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Category</label>
              <select
                value={partCategoryFilter}
                onChange={(e) => setPartCategoryFilter(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="">Men & Women</option>
                <option value="M">Men Only (M)</option>
                <option value="F">Women Only (F)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Bib Number Status</label>
              <select
                value={partBibFilter}
                onChange={(e) => setPartBibFilter(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="">All Candidates</option>
                <option value="assigned">Assigned Only</option>
                <option value="unassigned">Unassigned Only (Needs Allocation)</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Bib No.</th>
                  <th className="py-2.5 px-3">Candidate Name</th>
                  <th className="py-2.5 px-3">Cat.</th>
                  <th className="py-2.5 px-3">Institute</th>
                  <th className="py-2.5 px-3">Registered Events</th>
                  <th className="py-2.5 px-3 text-center">Quota</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {participants.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-slate-500 italic">
                      No athletes found matching the filters.
                    </td>
                  </tr>
                ) : (
                  participants.map((p) => {
                    const pMax = p.maxNonRelay ?? dynamicMaxNonRelay;
                    const pInd = p.individualCount ?? 0;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => {
                              setBibModalTarget(p);
                              setIsBibModalOpen(true);
                            }}
                            className="hover:opacity-80 transition-opacity"
                            title="Click to assign or edit Bib Number"
                          >
                            <StatusBadge type="bib" value={p.chess_number} />
                          </button>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <ParticipantAvatar
                              participantId={p.id}
                              hasPhoto={p.hasPhoto}
                              name={p.name}
                              size="sm"
                              refreshKey={p.updated_at}
                            />
                            <div>
                              <span className="font-bold text-slate-900">{p.name}</span>
                              {p.athlete_id && (
                                <div className="text-[10px] text-slate-500 font-mono">ID: {p.athlete_id}</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge type="gender" value={p.gender} />
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-slate-800">{p.nit_short_name}</span>
                          <div className="text-[10px] text-slate-500">{p.nit_code}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1 max-w-md">
                            {p.events && p.events.length > 0 ? (
                              p.events.map((ev, i) => (
                                <span
                                  key={i}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    ev.type === 'relay'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-800 border border-slate-200'
                                  }`}
                                >
                                  {ev.name} {ev.isReserve ? '(R)' : ''}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">No events</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              pInd >= pMax
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {pInd}/{pMax}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleDownloadSingleIdCardPdf(p)}
                              className="p-1.5 text-slate-500 hover:text-amber-700 rounded hover:bg-amber-50"
                              title="Download Temporary ID Card PDF"
                            >
                              <BadgeCheck className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingParticipant(p);
                                setTargetNitForParticipant(p.nit_id);
                                setIsParticipantModalOpen(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-nitc-600 rounded hover:bg-slate-100"
                              title="Edit candidate & registrations"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteParticipantTarget(p)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                              title="Remove participant"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: TEMPORARY ID CARDS */}
      {activeTab === 'idcards' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Temporary Participant ID Cards</h3>
              <p className="text-xs text-slate-500">
                View participant ID cards by institute and download print-ready A4 sheets or individual cards.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDownloadInstituteIdCardsPdf(selectedIdCardNit)}
              disabled={!selectedIdCardNit || filteredIdCardParticipants.length === 0}
              className="px-4 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors self-start sm:self-auto"
            >
              <Download className="w-4 h-4" />
              Download All Institute Cards (PDF)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Select Institute</label>
              <select
                value={selectedIdCardNit}
                onChange={(e) => setSelectedIdCardNit(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white font-medium"
              >
                {nits.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.code}) — {n.participant_count || 0} Athlete(s)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter Athletes on Page</label>
              <div className="relative">
                <input
                  type="text"
                  value={idCardSearch}
                  onChange={(e) => setIdCardSearch(e.target.value)}
                  placeholder="Search by name or Bib Number..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md pr-8 bg-white"
                />
                <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5" />
              </div>
            </div>
          </div>

          {idCardLoading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading ID cards...</div>
          ) : filteredIdCardParticipants.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-300 rounded-xl">
              <BadgeCheck className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">No participants found for this selection.</p>
              <p className="text-xs text-slate-400 mt-1">Select an institute with registered athletes to preview and download ID cards.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredIdCardParticipants.map((p) => {
                const meetLabel =
                  settings?.meetYear && !String(settings?.meetName || '').includes(settings.meetYear)
                    ? `${settings?.meetName || 'All India Inter NIT Athletics Meet'} (${settings.meetYear})`
                    : `${settings?.meetName || 'All India Inter NIT Athletics Meet'}${settings?.meetYear ? ` • ${settings.meetYear}` : ''}`;

                return (
                  <div
                    key={p.id}
                    className="rounded-xl border-2 border-slate-300 bg-white shadow-sm overflow-hidden flex flex-col justify-between"
                  >
                    {/* Card Navy Header */}
                    <div className="bg-slate-900 px-4 py-2.5 text-center border-b border-slate-800">
                      <div className="text-[10px] font-extrabold text-white tracking-wider uppercase truncate">
                        {meetLabel}
                      </div>
                      <span className="inline-block mt-1 px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 font-extrabold text-[10px] uppercase tracking-wider">
                        TEMPORARY ID CARD{settings?.meetYear ? ` • ${settings.meetYear}` : ''}
                      </span>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 flex gap-3.5 items-start">
                      <ParticipantAvatar
                        participantId={p.id}
                        hasPhoto={p.hasPhoto}
                        name={p.name}
                        size="card"
                        refreshKey={p.updated_at}
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Candidate Name</div>
                          <div className="font-extrabold text-slate-900 text-sm leading-tight break-words">
                            {p.name}
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Institute Represented</div>
                          <div className="font-semibold text-slate-800 text-xs leading-tight">
                            {idCardData?.nit?.name}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-500">
                          Category: <span className="font-semibold text-slate-700">{p.gender === 'M' ? 'Men' : 'Women'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Prominent Bib Number & Footer */}
                    <div className="px-4 pb-3 space-y-2">
                      <div className="bg-slate-900 rounded-lg px-3 py-2 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                          Bib Number
                        </span>
                        <span
                          className={`font-mono font-extrabold text-sm ${
                            p.chess_number ? 'text-amber-400' : 'text-rose-300'
                          }`}
                        >
                          {p.chess_number || 'UNASSIGNED'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] italic text-slate-400">Temporary Verification Card</span>
                        <button
                          type="button"
                          onClick={() => handleDownloadSingleIdCardPdf(p)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded text-[11px] font-semibold border border-slate-300 flex items-center gap-1 transition-colors"
                        >
                          <Download className="w-3 h-3" />
                          Card PDF
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: PDF & EXCEL REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Event-Wise PDF & Excel Card */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Event-Wise Start List & Report</h3>
                  <p className="text-xs text-slate-500">Event start list PDF & multi-sheet Excel workbook (1 sheet per event)</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadEventPdf}
                    disabled={!selectedReportEvent}
                    className="px-3 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Event PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAllEventsExcel}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
                    title="One Excel workbook with a separate worksheet for each event"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Events Excel (.xlsx)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Event to Preview / Print PDF</label>
                <select
                  value={selectedReportEvent}
                  onChange={(e) => setSelectedReportEvent(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.category === 'M' ? 'Men' : 'Women'} - {ev.type})
                    </option>
                  ))}
                </select>
              </div>

              {/* Preview table: NO Category column, NO Status column; Category mentioned once in header */}
              {eventReportData && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="p-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 flex justify-between">
                    <span>
                      {eventReportData.event.name} — Category: {eventReportData.event.category === 'M' ? 'Men' : 'Women'}
                    </span>
                    <span>{eventReportData.count} Entries</span>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Bib No.</th>
                          <th className="py-2 px-3">Candidate Name</th>
                          <th className="py-2 px-3">Institute</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {eventReportData.participants.length === 0 ? (
                          <tr>
                            <td colSpan="3" className="py-6 text-center text-slate-400 italic">
                              No entries registered for this event yet.
                            </td>
                          </tr>
                        ) : (
                          eventReportData.participants.map((p, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono font-bold">{p.chess_number || 'Unassigned'}</td>
                              <td className="py-2 px-3 font-medium">
                                {p.name}
                                {eventReportData.event.type === 'relay' && p.is_reserve ? ' (Reserve)' : ''}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{p.nit_short_name || p.nit_name}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Institute-Wise PDF & Excel Card */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Institute Delegation Report</h3>
                  <p className="text-xs text-slate-500">Official roster PDF & multi-sheet Excel workbook (1 sheet per NIT)</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadNitPdf}
                    disabled={!selectedReportNit}
                    className="px-3 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    NIT PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAllInstitutesExcel}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
                    title="One Excel workbook with a separate worksheet for each institute"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Institutes Excel (.xlsx)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select NIT to Preview / Print PDF</label>
                <select
                  value={selectedReportNit}
                  onChange={(e) => setSelectedReportNit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                >
                  {nits.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Preview table */}
              {nitReportData && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="p-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 flex justify-between">
                    <span>{nitReportData.nit.name}</span>
                    <span>{nitReportData.count} Athletes</span>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Bib No.</th>
                          <th className="py-2 px-3">Name</th>
                          <th className="py-2 px-3">Category</th>
                          <th className="py-2 px-3">Events Count</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {nitReportData.participants.length === 0 ? (
                          <tr>
                            <td colSpan="4" className="py-6 text-center text-slate-400 italic">
                              No athletes registered for this institute yet.
                            </td>
                          </tr>
                        ) : (
                          nitReportData.participants.map((p, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono font-bold">{p.chess_number || 'Unassigned'}</td>
                              <td className="py-2 px-3 font-medium">{p.name}</td>
                              <td className="py-2 px-3">{p.gender === 'M' ? 'Men' : 'Women'}</td>
                              <td className="py-2 px-3 text-slate-700 font-bold">
                                {p.events ? p.events.length : 0} event(s)
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Participant Master Excel Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Participant Master Excel Export (.xlsx)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                One row per unique participant across the meet with columns: Candidate Name, Institute, Event 1, Event 2, Event 3, Relay Event 1, and Relay Event 2.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadParticipantExcel}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-2 transition-colors flex-shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              Download Participant Excel (.xlsx)
            </button>
          </div>
        </div>
      )}

      {/* TAB 7: MEET SETTINGS & CREDENTIALS (MAIN ADMIN ONLY) */}
      {isAdmin && activeTab === 'settings' && (
        <div className="space-y-6 max-w-3xl">
          {/* Meet Settings Form */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Meet Rules & Registration Deadline Configuration</h3>
              <p className="text-xs text-slate-500">
                Single source of truth for registration quotas, meet metadata, and the shared India Standard Time deadline.
              </p>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Meet Name
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.meetName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, meetName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Meet Year
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.meetYear}
                    onChange={(e) => setSettingsForm({ ...settingsForm, meetYear: e.target.value })}
                    placeholder="e.g. 2026"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Host Institute
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.hostInstitute}
                  onChange={(e) => setSettingsForm({ ...settingsForm, hostInstitute: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                />
              </div>

              {/* Shared Deadline in IST */}
              <div className="p-4 bg-slate-900 text-white rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      Shared Registration Deadline (IST)
                    </span>
                    <p className="text-[11px] text-slate-300">
                      Single deadline across the entire meet. No separate deadlines exist.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsForm.isRegistrationOpen}
                      onChange={(e) => setSettingsForm({ ...settingsForm, isRegistrationOpen: e.target.checked })}
                      className="w-4 h-4 text-emerald-500 rounded"
                    />
                    <span className="text-xs font-bold text-slate-200">
                      {settingsForm.isRegistrationOpen ? 'Registration OPEN' : 'Registration CLOSED'}
                    </span>
                  </label>
                </div>

                <div>
                  <input
                    type="datetime-local"
                    required
                    value={
                      settingsForm.registrationDeadline
                        ? new Date(settingsForm.registrationDeadline).toISOString().slice(0, 16)
                        : ''
                    }
                    onChange={(e) => {
                      const localIso = new Date(e.target.value).toISOString();
                      setSettingsForm({ ...settingsForm, registrationDeadline: localIso });
                    }}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white font-mono"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Current Deadline in IST:{' '}
                    <span className="text-amber-300 font-mono font-bold">
                      {settingsForm.registrationDeadline
                        ? new Date(settingsForm.registrationDeadline).toLocaleString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            dateStyle: 'medium',
                            timeStyle: 'medium'
                          }) + ' IST'
                        : 'None'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Rule quotas */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Max Per NIT (Indiv)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={settingsForm.maxIndividualPerNit}
                    onChange={(e) => setSettingsForm({ ...settingsForm, maxIndividualPerNit: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                  <span className="text-[10px] text-slate-500">Default: 2</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Max Non-Relay / Candidate
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={settingsForm.maxNonRelayPerCandidate}
                    onChange={(e) => setSettingsForm({ ...settingsForm, maxNonRelayPerCandidate: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                  <span className="text-[10px] text-slate-500">Default: 3</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Relay Roster Size
                  </label>
                  <input
                    type="number"
                    min="2"
                    max="10"
                    value={settingsForm.relayRosterSize}
                    onChange={(e) => setSettingsForm({ ...settingsForm, relayRosterSize: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                  <span className="text-[10px] text-slate-500">Default: 4</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Relay Reserves
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={settingsForm.relayReserveSlots}
                    onChange={(e) => setSettingsForm({ ...settingsForm, relayReserveSlots: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                  <span className="text-[10px] text-slate-500">Default: 2</span>
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-200">
                <button
                  type="submit"
                  className="px-6 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                >
                  Save Settings & Update Rules
                </button>
              </div>
            </form>
          </div>

          {/* Admin Login Credentials Form */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
              <KeyRound className="w-5 h-5 text-nitc-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Admin Login Credentials</h3>
                <p className="text-xs text-slate-500">
                  Update your Main Administrator User ID and/or Password. Current password verification is required.
                </p>
              </div>
            </div>

            {credError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{credError}</span>
              </div>
            )}

            {credSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{credSuccess}</span>
              </div>
            )}

            <form onSubmit={handleUpdateAdminCredentials} className="space-y-4">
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
                    placeholder="Enter your current password"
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
                    placeholder="e.g. admin"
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
                    placeholder="Leave blank to keep current password"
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
                    placeholder="Re-enter new password"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200">
                <button
                  type="submit"
                  disabled={credLoading || !credForm.currentPassword}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                >
                  {credLoading ? 'Updating Credentials...' : 'Update Admin Login Credentials'}
                </button>
              </div>
            </form>
          </div>

          {/* Danger Zone: Wipe Demo Details & Start Fresh (Main Admin ONLY) */}
          <div className="p-5 rounded-xl bg-rose-50/70 border border-rose-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-rose-900">
                  <ShieldAlert className="w-5 h-5 text-rose-600 flex-shrink-0" />
                  <h4 className="text-sm font-bold">Wipe Demo Details & Start Website Fresh</h4>
                </div>
                <p className="text-xs text-rose-800 mt-1 max-w-xl">
                  Deletes all test athletes, mock event registrations, member/sub-admin accounts, uploaded photos, and resets all 32 institutes to draft status.
                  <strong className="block mt-0.5 text-rose-950">The authoritative list of 32 NITs, Main Admin account, and official athletic events are preserved.</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResetAdminPassword('');
                  setResetError(null);
                  setIsResetFreshModalOpen(true);
                }}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 flex-shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                Wipe Demo Data & Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: AUDIT TRAIL (MAIN ADMIN ONLY) */}
      {isAdmin && activeTab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Security & Operational Audit Trail</h3>
              <p className="text-xs text-slate-500">
                Immutable audit of sensitive actions including password reveals, account changes, Bib Number assignments, and registration edits.
              </p>
            </div>
            <button
              type="button"
              onClick={loadAuditLogs}
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-x-auto max-h-[550px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 uppercase font-bold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Timestamp (IST)</th>
                  <th className="py-2.5 px-3">Admin / User</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-3">Audit Details</th>
                  <th className="py-2.5 px-3 text-right">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </td>
                    <td className="py-2 px-3 font-bold text-slate-900">
                      {log.username} ({log.role})
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          log.action.includes('REVEAL')
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : log.action.includes('RESET') || log.action.includes('DELETED')
                            ? 'bg-rose-100 text-rose-900'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-600">
                      {log.target_type}:{log.target_id || 'all'}
                    </td>
                    <td className="py-2 px-3 font-sans text-slate-700">
                      {JSON.stringify(log.details)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-400">{log.ip_address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODALS */}
      {isAdmin && (
        <PasswordRevealModal
          isOpen={Boolean(revealModalTarget)}
          targetAccount={revealModalTarget}
          onClose={() => setRevealModalTarget(null)}
        />
      )}

      <ChessNumberModal
        isOpen={isBibModalOpen}
        participant={bibModalTarget}
        nits={nits}
        onClose={() => {
          setIsBibModalOpen(false);
          setBibModalTarget(null);
        }}
        onSuccess={(res) => {
          notifySuccess(res.message);
          loadParticipants();
          loadAllData();
          if (activeTab === 'idcards' && selectedIdCardNit) {
            loadIdCardRoster(selectedIdCardNit);
          }
        }}
      />

      <EventModal
        isOpen={isEventModalOpen}
        event={editingEvent}
        onClose={() => {
          setIsEventModalOpen(false);
          setEditingEvent(null);
        }}
        onSuccess={(res) => {
          notifySuccess(res.message);
          loadAllData();
        }}
      />

      {isAdmin && (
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
            loadAllData();
          }}
        />
      )}

      <ParticipantModal
        isOpen={isParticipantModalOpen}
        participant={editingParticipant}
        nitId={targetNitForParticipant}
        allEvents={events}
        maxNonRelay={dynamicMaxNonRelay}
        maxPerNit={dynamicMaxPerNit}
        onClose={() => {
          setIsParticipantModalOpen(false);
          setEditingParticipant(null);
          setTargetNitForParticipant(null);
        }}
        onSuccess={(res) => {
          notifySuccess(res.message);
          loadParticipants();
          loadAllData();
          if (activeTab === 'idcards' && selectedIdCardNit) {
            loadIdCardRoster(selectedIdCardNit);
          }
        }}
      />

      <ConfirmModal
        isOpen={Boolean(deleteAccountTarget)}
        onClose={() => setDeleteAccountTarget(null)}
        onConfirm={handleConfirmDeleteAccount}
        title={`Delete Account "${deleteAccountTarget?.username}"?`}
        message={`Are you sure you want to delete "${deleteAccountTarget?.username}"? Active sessions for this user will be immediately revoked. All existing participant records, event registrations, and audit history are safely preserved.`}
        confirmText="Delete Account"
        isDanger={true}
        loading={deletingAccountLoading}
      />

      <ConfirmModal
        isOpen={Boolean(deleteEventTarget)}
        onClose={() => setDeleteEventTarget(null)}
        onConfirm={handleConfirmDeleteEvent}
        title={`Delete Event "${deleteEventTarget?.name}"?`}
        message="Are you sure you want to remove this event from the meet?"
        confirmText="Delete Event"
        isDanger={true}
      />

      <ConfirmModal
        isOpen={Boolean(deleteParticipantTarget)}
        onClose={() => setDeleteParticipantTarget(null)}
        onConfirm={handleConfirmDeleteParticipant}
        title={`Remove Participant "${deleteParticipantTarget?.name}"?`}
        message="This will remove the athlete and their event registrations from the meet."
        confirmText="Remove Athlete"
        isDanger={true}
      />

      {/* Unlock / Reopen Registration Modal */}
      {isUnlockModalOpen && unlockTargetNit && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/60 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-amber-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Unlock className="w-5 h-5 text-amber-200" />
                <h3 className="font-bold text-sm">Reopen Registration for Editing</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsUnlockModalOpen(false)}
                className="text-amber-200 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleUnlockRegistration} className="p-6 space-y-4">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Reopen Submitted Registration</span>
                  All existing athlete entries for <strong>{unlockTargetNit.nitName}</strong> will be preserved.
                  The NIT coordinator will be able to add, edit, or remove entries again.
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                  Reason for Reopening (Optional)
                </label>
                <textarea
                  rows={2}
                  value={unlockReason}
                  onChange={(e) => setUnlockReason(e.target.value)}
                  placeholder="e.g. Accidental submission, entry correction needed..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              {unlockError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{unlockError}</div>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsUnlockModalOpen(false)}
                  disabled={unlockLoading}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={unlockLoading}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5"
                >
                  <Unlock className="w-4 h-4" />
                  {unlockLoading ? 'Reopening...' : 'Reopen & Allow Edits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fresh Reset Confirmation Modal (Main Admin ONLY) */}
      {isAdmin && isResetFreshModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/60 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-rose-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-300" />
                <h3 className="font-bold text-sm">Confirm Fresh Meet Reset</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsResetFreshModalOpen(false)}
                className="text-rose-200 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleResetMeetFresh} className="p-6 space-y-4">
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs flex gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Permanent Deletion of All Test / Demo Records</span>
                  This will wipe all registered athletes, event entries, photos, and Member/Sub-admin login accounts.
                  Your Main Administrator account, the 32 official NITs, and standard athletics events will remain.
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Re-Enter Admin Password to Authorize *
                </label>
                <input
                  type="password"
                  required
                  value={resetAdminPassword}
                  onChange={(e) => setResetAdminPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                  autoFocus
                />
              </div>

              {resetError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {resetError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsResetFreshModalOpen(false)}
                  disabled={resetLoading}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetLoading || !resetAdminPassword}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5"
                >
                  {resetLoading ? 'Wiping Demo Data...' : 'Wipe & Reset to Fresh'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
