import React, { useState, useEffect } from 'react';
import {
  Users, Trophy, Award, Settings, FileText, FileSpreadsheet,
  Plus, Search, RefreshCw, Unlock, Download, CheckCircle,
  AlertTriangle, Edit3, Trash2, BadgeCheck, UserCheck, Printer, RotateCcw
} from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ChessNumberModal from '../components/ChessNumberModal';
import EventModal from '../components/EventModal';
import ParticipantModal from '../components/ParticipantModal';
import ParticipantAvatar from '../components/ParticipantAvatar';
import OfficialsPanel from '../components/OfficialsPanel';
import UnifiedIdCard from '../components/UnifiedIdCard';
import ConfirmModal from '../components/ConfirmModal';

/**
 * Athletics Operational Administration Portal (Main Admin & Sub-admin):
 * Holds Athletics Overview, Events Management, Participants & Bib Numbers,
 * Athletics Managers & Staff, ID Cards, PDF/Excel Reports,
 * and Athletics Rules & Limits.
 */
export default function AdminDashboard({ onSettingsUpdated }) {
  const [activeTab, setActiveTab] = useState('overview'); // overview, events, participants, officials, idcards, reports, rules
  const [stats, setStats] = useState(null);
  const [nits, setNits] = useState([]);
  const [events, setEvents] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Modals state
  const [bibModalTarget, setBibModalTarget] = useState(null);
  const [isBibModalOpen, setIsBibModalOpen] = useState(false);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deleteEventTarget, setDeleteEventTarget] = useState(null);
  const [isParticipantModalOpen, setIsParticipantModalOpen] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState(null);
  const [targetNitForParticipant, setTargetNitForParticipant] = useState(null);
  const [deleteParticipantTarget, setDeleteParticipantTarget] = useState(null);
  const [unassignBibTarget, setUnassignBibTarget] = useState(null);
  const [unassignLoading, setUnassignLoading] = useState(false);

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

  // Athletics-specific settings (Relay team size is fixed at 6 equal participants)
  const [athleticsRulesForm, setAthleticsRulesForm] = useState({
    maxIndividualPerNit: 2,
    maxNonRelayPerCandidate: 3
  });

  useEffect(() => {
    loadAllData();
  }, []);

  async function loadAllData() {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, nitsRes, evRes, setRes] = await Promise.all([
        api.getStats(),
        api.getNits(),
        api.getEvents(),
        api.getSettings()
      ]);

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
        setAthleticsRulesForm({
          maxIndividualPerNit: setRes.settings.maxIndividualPerNit || 2,
          maxNonRelayPerCandidate: setRes.settings.maxNonRelayPerCandidate || 3
        });
      }

      loadParticipants();
    } catch (err) {
      setError(err.message || 'Failed to load Athletics dashboard data.');
    } finally {
      setLoading(false);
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

  async function handleConfirmUnassignBib() {
    if (!unassignBibTarget) return;
    setUnassignLoading(true);
    setError(null);
    try {
      const res = await api.unassignBibNumber(unassignBibTarget.id);
      if (res.success) {
        notifySuccess(res.message);
        setUnassignBibTarget(null);
        await loadParticipants();
        await loadAllData();
        if (activeTab === 'idcards' && selectedIdCardNit) {
          loadIdCardRoster(selectedIdCardNit);
        }
      }
    } catch (err) {
      setError(err.message);
      setUnassignBibTarget(null);
    } finally {
      setUnassignLoading(false);
    }
  }

  async function handleSaveAthleticsRules(e) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.updateAthleticsSettings({
        maxIndividualPerNit: parseInt(athleticsRulesForm.maxIndividualPerNit, 10),
        maxNonRelayPerCandidate: parseInt(athleticsRulesForm.maxNonRelayPerCandidate, 10)
      });
      if (res.success) {
        notifySuccess(res.message);
        if (res.settings) setSettings(res.settings);
        await loadParticipants();
        if (onSettingsUpdated) onSettingsUpdated();
      }
    } catch (err) {
      setError(err.message);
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

  async function loadEventReport(eventId) {
    if (!eventId) return;
    try {
      const res = await api.getEventReport(eventId);
      if (res.success) setEventReportData(res);
    } catch (err) {
      console.error(err);
    }
  }

  async function loadNitReport(nitId) {
    if (!nitId) return;
    try {
      const res = await api.getInstituteReport(nitId);
      if (res.success) setNitReportData(res);
    } catch (err) {
      console.error(err);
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
      downloadBlob(blob, `${chosenNit?.code || 'NIT'}_Athletics_Entry_List.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadInstituteExcel() {
    if (!selectedReportNit) return;
    try {
      const blob = await api.downloadInstituteExcel(selectedReportNit);
      const chosenNit = nits.find((n) => String(n.id) === String(selectedReportNit));
      downloadBlob(blob, `${chosenNit?.code || 'NIT'}_Athletics_Entry_List.xlsx`);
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
      downloadBlob(blob, `${chosenNit?.code || 'NIT'}_Athletics_ID_Cards.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadSingleIdCardPdf(participant) {
    try {
      const blob = await api.downloadParticipantIdCardPdf(participant.id);
      const safeName = (participant.name || 'Athlete').replace(/[^a-zA-Z0-9]/g, '_');
      downloadBlob(blob, `ID_Card_${safeName}_${participant.id}.pdf`);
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

  useEffect(() => {
    loadParticipants();
  }, [partNitFilter, partCategoryFilter, partBibFilter]);

  useEffect(() => {
    if (activeTab === 'idcards' && selectedIdCardNit) {
      loadIdCardRoster(selectedIdCardNit);
    }
    if (activeTab === 'reports') {
      if (selectedReportEvent) loadEventReport(selectedReportEvent);
      if (selectedReportNit) loadNitReport(selectedReportNit);
    }
  }, [activeTab, selectedIdCardNit, selectedReportEvent, selectedReportNit]);

  const dynamicMaxNonRelay = settings?.maxNonRelayPerCandidate ?? 3;
  const dynamicMaxPerNit = settings?.maxIndividualPerNit ?? 2;

  const tabs = [
    { id: 'overview', label: 'Overview & Stats', icon: Trophy },
    { id: 'events', label: 'Events Management', icon: Award, badge: events.length },
    { id: 'participants', label: 'Participants & Bib Numbers', icon: Users, badge: stats?.totalAthletes },
    { id: 'officials', label: 'Managers & Staff', icon: UserCheck },
    { id: 'idcards', label: 'ID Cards', icon: BadgeCheck },
    { id: 'reports', label: 'PDF & Excel Reports', icon: FileText },
    { id: 'rules', label: 'Athletics Settings', icon: Settings }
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
      <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-800 no-print">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
              ATHLETICS OPERATIONS • ALL INDIA INTER NIT ATHLETICS & YOGA 2026-27
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
            Athletics Administration
          </h1>
          <p className="text-xs text-slate-300 mt-0.5">
            Manage Athletics events, participant records, Bib Numbers, Athletics rules & limits, Managers & Staff, ID cards, and reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2 shadow-sm no-print">
          <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-medium flex items-center gap-2 shadow-sm no-print">
          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 overflow-x-auto gap-2 text-xs font-semibold no-print">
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
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Athletics Rules</span>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalEvents} Events</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Max {dynamicMaxPerNit}/NIT • Max {dynamicMaxNonRelay}/Athlete
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">National Institutes of Technology (Athletics Status)</h3>
                <p className="text-xs text-slate-500">Athlete counts, Athletics Manager/Staff coverage, and submission state</p>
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
                    <th className="py-2.5 px-4 text-center">Officials</th>
                    <th className="py-2.5 px-4 text-center">Registration Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan="5" className="py-8 text-center text-slate-400">Loading...</td>
                    </tr>
                  ) : (
                    nits.map((nit) => (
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
                        <td className="py-2.5 px-4 text-center text-[11px]">
                          <span className={nit.athletics_manager_count === 1 ? 'text-emerald-700 font-bold' : 'text-amber-700 font-semibold'}>
                            Mgr: {nit.athletics_manager_count || 0}/1
                          </span>{' '}
                          • Staff: {nit.athletics_staff_count || 0}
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
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EVENTS MANAGEMENT */}
      {activeTab === 'events' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Athletics Events</h3>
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
                    <td className="py-2.5 px-4 text-center"><StatusBadge type="gender" value={ev.category} /></td>
                    <td className="py-2.5 px-4 text-center"><StatusBadge type="event_type" value={ev.type} /></td>
                    <td className="py-2.5 px-4 text-center font-bold text-slate-900">{ev.registered_count || 0}</td>
                    <td className="py-2.5 px-4 text-center font-bold text-slate-700">{ev.participating_nits_count || 0}</td>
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
                          title={(ev.registered_count || 0) > 0 ? 'Cannot delete an event with active registrations' : 'Delete Event'}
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

      {/* TAB 3: PARTICIPANTS & BIB NUMBERS */}
      {activeTab === 'participants' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Athletics Participants & Bib Numbers Directory</h3>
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
                <Search onClick={loadParticipants} className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2 cursor-pointer" />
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
                  <option key={n.id} value={n.id}>{n.short_name} ({n.code})</option>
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
                <option value="unassigned">Unassigned Only</option>
              </select>
            </div>
          </div>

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
                    <td colSpan="7" className="py-8 text-center text-slate-500 italic">No athletes found matching the filters.</td>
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
                        <td className="py-2.5 px-3"><StatusBadge type="gender" value={p.gender} /></td>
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
                                  {ev.name}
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
                            {p.chess_number && (
                              <button
                                type="button"
                                onClick={() => setUnassignBibTarget(p)}
                                className="p-1.5 text-slate-500 hover:text-orange-700 rounded hover:bg-orange-50"
                                title="Unassign Bib Number"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDownloadSingleIdCardPdf(p)}
                              className="p-1.5 text-slate-500 hover:text-amber-700 rounded hover:bg-amber-50"
                              title="Download ID Card PDF"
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
                              title="Edit candidate"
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

      {/* TAB 4: ATHLETICS MANAGERS & STAFF */}
      {activeTab === 'officials' && (
        <OfficialsPanel
          sport="athletics"
          nits={nits}
          isAdminView={true}
          onChanged={loadAllData}
        />
      )}

      {/* TAB 5: ID CARDS (ATHLETICS PARTICIPANTS) */}
      {activeTab === 'idcards' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 no-print">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Athletics Participant ID Cards</h3>
              <p className="text-xs text-slate-500">
                View, print, and download participant ID cards by institute (includes Bib Number).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {filteredIdCardParticipants.length > 0 && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  Print Page
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDownloadInstituteIdCardsPdf(selectedIdCardNit)}
                disabled={!selectedIdCardNit || filteredIdCardParticipants.length === 0}
                className="px-4 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-4 h-4" />
                Download All Institute Cards (PDF)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs no-print">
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
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredIdCardParticipants.map((p) => (
                <UnifiedIdCard
                  key={p.id}
                  record={p}
                  nit={idCardData?.nit}
                  cardType="athletics"
                  sportLabel="Athletics"
                  photoUrl={`/api/participants/${p.id}/photo`}
                  onDownloadPdf={handleDownloadSingleIdCardPdf}
                />
              ))}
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
                    className="px-3 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Event PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAllEventsExcel}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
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
                            <td colSpan="3" className="py-6 text-center text-slate-400 italic">No entries registered yet.</td>
                          </tr>
                        ) : (
                          eventReportData.participants.map((p, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono font-bold">{p.chess_number || 'Unassigned'}</td>
                              <td className="py-2 px-3 font-medium">
                                {p.name}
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
                  <p className="text-xs text-slate-500">Selected institute PDF & Excel (1 row/participant, Event 1-3 & Relay 1-2)</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadNitPdf}
                    disabled={!selectedReportNit}
                    className="px-3 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    NIT PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadInstituteExcel}
                    disabled={!selectedReportNit}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Institute Excel (.xlsx)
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
                    <option key={n.id} value={n.id}>{n.name} ({n.code})</option>
                  ))}
                </select>
              </div>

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
                            <td colSpan="4" className="py-6 text-center text-slate-400 italic">No athletes registered yet.</td>
                          </tr>
                        ) : (
                          nitReportData.participants.map((p, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono font-bold">{p.chess_number || 'Unassigned'}</td>
                              <td className="py-2 px-3 font-medium">{p.name}</td>
                              <td className="py-2 px-3">{p.gender === 'M' ? 'Men' : 'Women'}</td>
                              <td className="py-2 px-3 text-slate-700 font-bold">{p.events ? p.events.length : 0} event(s)</td>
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

      {/* TAB 7: ATHLETICS SETTINGS */}
      {activeTab === 'rules' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 max-w-3xl space-y-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Athletics Rules & Participation Limits</h3>
            <p className="text-xs text-slate-500">
              Configure individual Athletics participation limits. Changes apply immediately to server validation and Member/Admin interfaces.
            </p>
          </div>

          <form onSubmit={handleSaveAthleticsRules} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Max Per NIT (Indiv)
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  required
                  value={athleticsRulesForm.maxIndividualPerNit}
                  onChange={(e) => setAthleticsRulesForm({ ...athleticsRulesForm, maxIndividualPerNit: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold"
                />
                <span className="text-[11px] text-slate-500">Max athletes from one NIT per individual event (Default: 2)</span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Max Non-Relay / Candidate
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  required
                  value={athleticsRulesForm.maxNonRelayPerCandidate}
                  onChange={(e) => setAthleticsRulesForm({ ...athleticsRulesForm, maxNonRelayPerCandidate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold"
                />
                <span className="text-[11px] text-slate-500">Max non-relay events allowed per athlete (Default: 3)</span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950">
              <div className="font-bold">Relay Team Policy</div>
              <p className="text-amber-900 mt-0.5">
                Every relay team must have <strong>at least 4 and at most 6 equal participants</strong> with no primary/reserve distinction before final submission.
              </p>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200">
              <button
                type="submit"
                className="px-6 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
              >
                Save Athletics Rules & Limits
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODALS */}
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
        isOpen={Boolean(deleteEventTarget)}
        onClose={() => setDeleteEventTarget(null)}
        onConfirm={handleConfirmDeleteEvent}
        title={`Delete Event "${deleteEventTarget?.name}"?`}
        message="Are you sure you want to remove this event from the meet?"
        confirmText="Delete Event"
        isDanger={true}
      />

      <ConfirmModal
        isOpen={Boolean(unassignBibTarget)}
        onClose={() => setUnassignBibTarget(null)}
        onConfirm={handleConfirmUnassignBib}
        title={`Unassign Bib Number "${unassignBibTarget?.chess_number}"?`}
        message={`This will clear the Bib Number assigned to "${unassignBibTarget?.name}" without deleting the participant or their event entries. This action is recorded in the audit log.`}
        confirmText="Unassign Bib Number"
        isDanger={true}
        loading={unassignLoading}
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

      {isUnlockModalOpen && unlockTargetNit && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/60">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-amber-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Unlock className="w-5 h-5 text-amber-200" />
                <h3 className="font-bold text-sm">Reopen Athletics Registration</h3>
              </div>
              <button onClick={() => setIsUnlockModalOpen(false)} className="text-amber-200 hover:text-white p-1">✕</button>
            </div>
            <form onSubmit={handleUnlockRegistration} className="p-6 space-y-4">
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-3 rounded-lg">
                All existing athlete entries for <strong>{unlockTargetNit.nitName}</strong> will be preserved and reopened for editing.
              </p>
              <textarea
                rows={2}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Reason for reopening (optional)"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              {unlockError && <div className="text-xs text-rose-700">{unlockError}</div>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsUnlockModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs">Cancel</button>
                <button type="submit" disabled={unlockLoading} className="px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-bold">
                  {unlockLoading ? 'Reopening...' : 'Reopen & Allow Edits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
