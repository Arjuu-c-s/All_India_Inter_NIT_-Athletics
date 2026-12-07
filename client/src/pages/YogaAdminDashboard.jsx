import React, { useState, useEffect } from 'react';
import {
  Sparkles, Users, BadgeCheck, FileText, Download, FileSpreadsheet,
  Plus, Search, Edit3, Trash2, CheckCircle, AlertTriangle, RefreshCw,
  Unlock, UserCheck, Printer, Settings
} from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ParticipantAvatar from '../components/ParticipantAvatar';
import YogaParticipantModal from '../components/YogaParticipantModal';
import OfficialsPanel from '../components/OfficialsPanel';
import UnifiedIdCard from '../components/UnifiedIdCard';
import ConfirmModal from '../components/ConfirmModal';

export default function YogaAdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview'); // overview | participants | officials | idcards | reports
  const [nits, setNits] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [quotas, setQuotas] = useState({ yogaMaxMenPerNit: 5, yogaMaxWomenPerNit: 5 });
  const [quotaForm, setQuotaForm] = useState({ yogaMaxMenPerNit: 5, yogaMaxWomenPerNit: 5 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Filters
  const [partSearch, setPartSearch] = useState('');
  const [partNitFilter, setPartNitFilter] = useState('');
  const [partGenderFilter, setPartGenderFilter] = useState('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState(null);
  const [targetNitId, setTargetNitId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Unlock modal
  const [unlockTargetNit, setUnlockTargetNit] = useState(null);
  const [unlockReason, setUnlockReason] = useState('');

  // ID Cards & Reports state
  const [selectedIdCardNit, setSelectedIdCardNit] = useState('');
  const [idCardSearch, setIdCardSearch] = useState('');
  const [idCardData, setIdCardData] = useState(null);
  const [idCardLoading, setIdCardLoading] = useState(false);

  const [selectedReportNit, setSelectedReportNit] = useState('');
  const [reportData, setReportData] = useState(null);

  useEffect(() => {
    loadOverview();
  }, []);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const [nitsRes, partRes] = await Promise.all([
        api.getYogaNits(),
        api.getYogaParticipants()
      ]);

      if (nitsRes.success) {
        setNits(nitsRes.nits || []);
        if (nitsRes.quotas) {
          setQuotas(nitsRes.quotas);
          setQuotaForm({
            yogaMaxMenPerNit: nitsRes.quotas.yogaMaxMenPerNit,
            yogaMaxWomenPerNit: nitsRes.quotas.yogaMaxWomenPerNit
          });
        }
        if (nitsRes.nits?.length > 0) {
          setSelectedIdCardNit((prev) => prev || String(nitsRes.nits[0].id));
          setSelectedReportNit((prev) => prev || String(nitsRes.nits[0].id));
        }
      }
      if (partRes.success) {
        setParticipants(partRes.participants || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load Yoga admin data.');
    } finally {
      setLoading(false);
    }
  }

  async function loadFilteredParticipants() {
    try {
      const res = await api.getYogaParticipants({
        nitId: partNitFilter,
        category: partGenderFilter,
        search: partSearch
      });
      if (res.success) setParticipants(res.participants || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadFilteredParticipants();
  }, [partNitFilter, partGenderFilter]);

  useEffect(() => {
    if (activeTab === 'idcards' && selectedIdCardNit) {
      loadIdCardRoster(selectedIdCardNit);
    }
    if (activeTab === 'reports' && selectedReportNit) {
      loadReportRoster(selectedReportNit);
    }
  }, [activeTab, selectedIdCardNit, selectedReportNit]);

  async function loadIdCardRoster(nitId) {
    setIdCardLoading(true);
    try {
      const res = await api.getYogaSummary(nitId);
      if (res.success) setIdCardData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setIdCardLoading(false);
    }
  }

  async function loadReportRoster(nitId) {
    try {
      const res = await api.getYogaSummary(nitId);
      if (res.success) setReportData(res);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveQuotas(e) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.updateYogaSettings({
        yogaMaxMenPerNit: parseInt(quotaForm.yogaMaxMenPerNit, 10),
        yogaMaxWomenPerNit: parseInt(quotaForm.yogaMaxWomenPerNit, 10)
      });
      if (res.success) {
        notifySuccess(res.message);
        await loadOverview();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteParticipant() {
    if (!deleteTarget) return;
    try {
      const res = await api.deleteYogaParticipant(deleteTarget.id);
      if (res.success) {
        notifySuccess(res.message);
        await loadOverview();
        await loadFilteredParticipants();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteTarget(null);
    }
  }

  async function handleUnlockNit(e) {
    e.preventDefault();
    if (!unlockTargetNit) return;
    try {
      const res = await api.unlockYogaRegistration(unlockTargetNit.id, unlockReason);
      if (res.success) {
        notifySuccess(res.message);
        setUnlockTargetNit(null);
        setUnlockReason('');
        await loadOverview();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadInstitutePdf(nitId) {
    if (!nitId) return;
    try {
      const blob = await api.downloadYogaInstitutePdf(nitId);
      const chosen = nits.find((n) => String(n.id) === String(nitId));
      downloadBlob(blob, `${chosen?.code || 'NIT'}_Yoga_Entry_List.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadInstituteExcel(nitId) {
    if (!nitId) return;
    try {
      const blob = await api.downloadYogaInstituteExcel(nitId);
      const chosen = nits.find((n) => String(n.id) === String(nitId));
      downloadBlob(blob, `${chosen?.code || 'NIT'}_Yoga_Participants.xlsx`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadAllExcel() {
    try {
      const blob = await api.downloadAllYogaInstitutesExcel();
      downloadBlob(blob, 'AIINIT_Calicut_Yoga_Institute_Wise.xlsx');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadInstituteIdCardsPdf(nitId) {
    if (!nitId) return;
    try {
      const blob = await api.downloadYogaInstituteIdCardsPdf(nitId);
      const chosen = nits.find((n) => String(n.id) === String(nitId));
      downloadBlob(blob, `${chosen?.code || 'NIT'}_Yoga_ID_Cards.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadSingleIdCardPdf(p) {
    try {
      const blob = await api.downloadYogaParticipantIdCardPdf(p.id);
      const safeName = (p.name || 'Yoga').replace(/[^a-zA-Z0-9]/g, '_');
      downloadBlob(blob, `Yoga_ID_Card_${safeName}_${p.id}.pdf`);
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

  const totalMen = nits.reduce((sum, n) => sum + (n.male_count || 0), 0);
  const totalWomen = nits.reduce((sum, n) => sum + (n.female_count || 0), 0);
  const submittedNitsCount = nits.filter((n) => n.submission_status === 'submitted').length;

  const selectedNitForModal = targetNitId ? nits.find((n) => String(n.id) === String(targetNitId)) : null;

  const filteredIdCards = (idCardData?.participants || []).filter((p) => {
    if (!idCardSearch.trim()) return true;
    const t = idCardSearch.trim().toLowerCase();
    return (p.name || '').toLowerCase().includes(t) || (p.athlete_id || '').toLowerCase().includes(t);
  });

  const tabs = [
    { id: 'overview', label: 'Overview & Quotas', icon: Sparkles },
    { id: 'participants', label: 'Yoga Participants', icon: Users, badge: totalMen + totalWomen },
    { id: 'officials', label: 'Yoga Managers & Staff', icon: UserCheck },
    { id: 'idcards', label: 'Yoga ID Cards', icon: BadgeCheck },
    { id: 'reports', label: 'Yoga PDF & Excel Reports', icon: FileText }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Banner */}
      <div className="bg-teal-950 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-teal-800 no-print">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-500/20 text-teal-200 border border-teal-500/30">
            YOGA OPERATIONS • ALL INDIA INTER NIT ATHLETICS & YOGA 2026-27
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
            Yoga Competition Administration
          </h1>
          <p className="text-xs text-teal-200 mt-0.5">
            Configure Men & Women Yoga quotas per NIT, inspect registrations, manage Yoga Managers & Staff, and generate ID cards & exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadAllExcel}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" />
            All Institutes Yoga Excel
          </button>
        </div>
      </div>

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
                  ? 'border-teal-700 text-teal-800 font-bold bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-slate-100 text-slate-700">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & MEN/WOMEN YOGA QUOTAS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Quota Settings Form */}
            <form
              onSubmit={handleSaveQuotas}
              className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4"
            >
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                <Settings className="w-4 h-4 text-teal-700" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Yoga Per-NIT Quotas</h3>
                  <p className="text-[11px] text-slate-500">Managers & staff do not count toward limits</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Max Men / NIT
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={quotaForm.yogaMaxMenPerNit}
                    onChange={(e) => setQuotaForm({ ...quotaForm, yogaMaxMenPerNit: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Max Women / NIT
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={quotaForm.yogaMaxWomenPerNit}
                    onChange={(e) => setQuotaForm({ ...quotaForm, yogaMaxWomenPerNit: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold shadow-sm"
              >
                Update Yoga Quotas
              </button>
            </form>

            {/* Summary Metrics */}
            <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold uppercase text-slate-500">Total Yoga Athletes</span>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{totalMen + totalWomen}</div>
                <div className="text-[11px] text-slate-500 mt-1">Men: {totalMen} | Women: {totalWomen}</div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold uppercase text-slate-500">Current Men Limit</span>
                <div className="text-2xl font-extrabold text-blue-700 mt-1">{quotas.yogaMaxMenPerNit}</div>
                <div className="text-[11px] text-slate-500 mt-1">Per institute</div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold uppercase text-slate-500">Current Women Limit</span>
                <div className="text-2xl font-extrabold text-pink-700 mt-1">{quotas.yogaMaxWomenPerNit}</div>
                <div className="text-[11px] text-slate-500 mt-1">Per institute</div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold uppercase text-slate-500">Submitted NITs</span>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1">{submittedNitsCount} / 32</div>
                <div className="text-[11px] text-slate-500 mt-1">Final Yoga entries</div>
              </div>
            </div>
          </div>

          {/* 32 NITs Yoga Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Institute Yoga Delegation Status</h3>
                <p className="text-xs text-slate-500">Per-NIT Men & Women participant counts, Managers, Staff, and submission status</p>
              </div>
              <button
                type="button"
                onClick={loadOverview}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg border border-slate-200 hover:bg-slate-50"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto max-h-[480px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 uppercase font-bold sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Institute Name</th>
                    <th className="py-2.5 px-4 text-center">Men (Quota)</th>
                    <th className="py-2.5 px-4 text-center">Women (Quota)</th>
                    <th className="py-2.5 px-4 text-center">Officials</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {nits.map((n) => (
                    <tr key={n.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{n.code}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{n.name}</td>
                      <td className="py-2.5 px-4 text-center font-bold">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                          {n.male_count || 0} / {quotas.yogaMaxMenPerNit}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center font-bold">
                        <span className="px-2 py-0.5 rounded bg-pink-50 text-pink-800 border border-pink-200">
                          {n.female_count || 0} / {quotas.yogaMaxWomenPerNit}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center text-[11px]">
                        <span className={n.manager_count === 1 ? 'text-emerald-700 font-bold' : 'text-amber-700 font-semibold'}>
                          Mgr: {n.manager_count || 0}/1
                        </span>{' '}
                        • Staff: {n.staff_count || 0}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <StatusBadge type="submission" value={n.submission_status} />
                        {n.submission_status === 'submitted' && (
                          <button
                            type="button"
                            onClick={() => setUnlockTargetNit(n)}
                            className="ml-2 px-2 py-0.5 text-[10px] font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded inline-flex items-center gap-1"
                          >
                            <Unlock className="w-3 h-3" /> Reopen
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: YOGA PARTICIPANTS */}
      {activeTab === 'participants' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Yoga Participants Directory</h3>
              <p className="text-xs text-slate-500">Quotas: Max {quotas.yogaMaxMenPerNit} Men & {quotas.yogaMaxWomenPerNit} Women per NIT</p>
            </div>
            {partNitFilter && (
              <button
                type="button"
                onClick={() => {
                  setEditingParticipant(null);
                  setTargetNitId(parseInt(partNitFilter, 10));
                  setIsModalOpen(true);
                }}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add Yoga Participant to NIT
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Search Name / Institute ID / Roll No</label>
              <div className="relative">
                <input
                  type="text"
                  value={partSearch}
                  onChange={(e) => setPartSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadFilteredParticipants()}
                  placeholder="Search..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md pr-8 bg-white"
                />
                <Search onClick={loadFilteredParticipants} className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2 cursor-pointer" />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Institute</label>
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
                value={partGenderFilter}
                onChange={(e) => setPartGenderFilter(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="">Men & Women</option>
                <option value="M">Men Only</option>
                <option value="F">Women Only</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Photo & Name</th>
                  <th className="py-2.5 px-3">Institute</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Date of Birth</th>
                  <th className="py-2.5 px-3">Institute ID / Roll No</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {participants.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-8 text-center text-slate-500 italic">No Yoga participants found.</td>
                  </tr>
                ) : (
                  participants.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <ParticipantAvatar
                            participantId={p.id}
                            photoPath={`/api/yoga/participants/${p.id}/photo`}
                            hasPhoto={p.hasPhoto}
                            name={p.name}
                            size="sm"
                            refreshKey={p.updated_at}
                          />
                          <span className="font-bold text-slate-900">{p.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">{p.nit_short_name}</div>
                        <div className="text-[10px] text-slate-500">{p.nit_code}</div>
                      </td>
                      <td className="py-2.5 px-3"><StatusBadge type="gender" value={p.gender} /></td>
                      <td className="py-2.5 px-3 font-mono">{p.date_of_birth}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{p.athlete_id}</td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleDownloadSingleIdCardPdf(p)}
                            className="p-1.5 text-slate-500 hover:text-amber-700 rounded hover:bg-amber-50"
                            title="Download Yoga ID Card PDF"
                          >
                            <BadgeCheck className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingParticipant(p);
                              setTargetNitId(p.nit_id);
                              setIsModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-teal-700 rounded hover:bg-slate-100"
                            title="Edit Participant"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                            title="Remove Participant"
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

      {/* TAB 3: YOGA MANAGERS & STAFF */}
      {activeTab === 'officials' && (
        <OfficialsPanel
          sport="yoga"
          nits={nits}
          isAdminView={true}
          onChanged={loadOverview}
        />
      )}

      {/* TAB 4: YOGA PARTICIPANT ID CARDS */}
      {activeTab === 'idcards' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 no-print">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Yoga Participant ID Cards</h3>
              <p className="text-xs text-slate-500">
                Displays participant name, photo, institute, and category (Institute ID / Roll No and Bib Number are not displayed on Yoga ID cards).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {filteredIdCards.length > 0 && (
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
                disabled={!selectedIdCardNit || filteredIdCards.length === 0}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                Download All Institute Yoga Cards (PDF)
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
                    {n.name} ({n.code}) — {n.participant_count || 0} Participant(s)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter Participants</label>
              <input
                type="text"
                value={idCardSearch}
                onChange={(e) => setIdCardSearch(e.target.value)}
                placeholder="Search by name or Institute ID / Roll No..."
                className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
              />
            </div>
          </div>

          {idCardLoading ? (
            <div className="py-10 text-center text-xs text-slate-500">Loading Yoga ID cards...</div>
          ) : filteredIdCards.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-300 rounded-xl">
              <BadgeCheck className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">No Yoga participants registered for this institute.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredIdCards.map((p) => (
                <UnifiedIdCard
                  key={p.id}
                  record={p}
                  nit={idCardData?.nit}
                  cardType="yoga"
                  sportLabel="Yoga"
                  photoUrl={`/api/yoga/participants/${p.id}/photo`}
                  onDownloadPdf={handleDownloadSingleIdCardPdf}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: YOGA PDF & EXCEL REPORTS */}
      {activeTab === 'reports' && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Yoga Institute-Wise PDF & Excel Reports</h3>
              <p className="text-xs text-slate-500">Download selected NIT Yoga roster (PDF/Excel) or multi-sheet Excel across all 32 NITs.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadInstitutePdf(selectedReportNit)}
                disabled={!selectedReportNit}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                Institute Yoga PDF
              </button>
              <button
                type="button"
                onClick={() => handleDownloadInstituteExcel(selectedReportNit)}
                disabled={!selectedReportNit}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Institute Yoga Excel
              </button>
              <button
                type="button"
                onClick={handleDownloadAllExcel}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                All 32 NITs Yoga Excel
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Select Institute</label>
            <select
              value={selectedReportNit}
              onChange={(e) => setSelectedReportNit(e.target.value)}
              className="w-full max-w-md px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
            >
              {nits.map((n) => (
                <option key={n.id} value={n.id}>{n.name} ({n.code})</option>
              ))}
            </select>
          </div>

          {reportData && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="p-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 flex justify-between">
                <span>{reportData.nit.name} ({reportData.nit.code})</span>
                <span>{reportData.participants.length} Participant(s)</span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Sl.</th>
                    <th className="py-2 px-3">Participant Name</th>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3">Date of Birth</th>
                    <th className="py-2 px-3">Institute ID / Roll No</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reportData.participants.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="py-6 text-center text-slate-400 italic">No Yoga participants registered yet.</td>
                    </tr>
                  ) : (
                    reportData.participants.map((p, idx) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-slate-900">{p.name}</td>
                        <td className="py-2 px-3">{p.gender === 'M' ? 'Men' : 'Women'}</td>
                        <td className="py-2 px-3 font-mono">{p.date_of_birth}</td>
                        <td className="py-2 px-3 font-mono font-semibold">{p.athlete_id}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <YogaParticipantModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingParticipant(null);
          setTargetNitId(null);
        }}
        participant={editingParticipant}
        nitId={targetNitId}
        maleCount={selectedNitForModal?.male_count || 0}
        femaleCount={selectedNitForModal?.female_count || 0}
        maxMen={quotas.yogaMaxMenPerNit}
        maxWomen={quotas.yogaMaxWomenPerNit}
        onSuccess={async (res) => {
          notifySuccess(res.message);
          await loadOverview();
          await loadFilteredParticipants();
        }}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteParticipant}
        title={`Remove ${deleteTarget?.name}?`}
        message="Are you sure you want to remove this Yoga participant?"
        confirmText="Remove"
        isDanger={true}
      />

      {unlockTargetNit && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/60">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-amber-700 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">Reopen Yoga Registration</h3>
              <button onClick={() => setUnlockTargetNit(null)} className="text-amber-100 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleUnlockNit} className="p-6 space-y-4">
              <p className="text-xs text-slate-700">
                Reopen submitted Yoga registration for <strong>{unlockTargetNit.name}</strong>? Existing participants & officials are preserved.
              </p>
              <textarea
                rows={2}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Reason (optional)"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setUnlockTargetNit(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-bold">Reopen</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
