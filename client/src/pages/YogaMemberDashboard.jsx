import React, { useState, useEffect } from 'react';
import {
  Sparkles, Download, Plus, Edit3, Trash2, CheckCircle2, AlertTriangle,
  Send, FileSpreadsheet, MapPin, Users
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ParticipantAvatar from '../components/ParticipantAvatar';
import YogaParticipantModal from '../components/YogaParticipantModal';
import OfficialsPanel from '../components/OfficialsPanel';
import ConfirmModal from '../components/ConfirmModal';

export default function YogaMemberDashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [activeSubTab, setActiveSubTab] = useState('participants'); // participants | officials
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user?.nitId) {
      loadData();
    }
  }, [user?.nitId]);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getYogaSummary(user.nitId);
      if (res.success) setSummary(res);
    } catch (err) {
      setError(err.message || 'Failed to load Yoga registration data.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitFinalYoga() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.submitYogaRegistration(user.nitId);
      if (res.success) {
        notifySuccess(res.message);
        await loadData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
      setIsSubmitConfirmOpen(false);
    }
  }

  async function handleDeleteParticipant() {
    if (!deleteTarget) return;
    try {
      const res = await api.deleteYogaParticipant(deleteTarget.id);
      if (res.success) {
        notifySuccess(res.message);
        await loadData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteTarget(null);
    }
  }

  async function handleDownloadYogaPdf() {
    try {
      const blob = await api.downloadYogaInstitutePdf(user.nitId);
      const code = summary?.nit?.code || 'NIT';
      downloadBlob(blob, `${code}_Yoga_Entry_List.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadYogaExcel() {
    try {
      const blob = await api.downloadYogaInstituteExcel(user.nitId);
      const code = summary?.nit?.code || 'NIT';
      downloadBlob(blob, `${code}_Yoga_Participants.xlsx`);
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

  const isLocked = summary?.submission?.status === 'submitted' || !summary?.settings?.isRegistrationOpen;
  const maxMen = summary?.settings?.yogaMaxMenPerNit ?? 5;
  const maxWomen = summary?.settings?.yogaMaxWomenPerNit ?? 5;
  const maleCount = summary?.stats?.maleCount ?? 0;
  const femaleCount = summary?.stats?.femaleCount ?? 0;
  const managerCount = summary?.stats?.managerCount ?? 0;
  const staffCount = summary?.stats?.staffCount ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Banner */}
      <div className="bg-teal-950 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-teal-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-500/20 text-teal-200 border border-teal-500/30">
              YOGA DELEGATION PORTAL • ALL INDIA INTER NIT ATHLETICS & YOGA 2026-27
            </span>
            <span className="text-teal-300 text-xs">Code: {summary?.nit?.code}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
            {summary?.nit?.name || user?.nitName}
          </h1>
          <div className="flex items-center gap-4 text-xs text-teal-200 mt-1">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              {summary?.nit?.city}, {summary?.nit?.state}
            </span>
            <span>•</span>
            <span>User ID: <span className="font-mono text-amber-300 font-bold">{user?.username}</span></span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="bg-teal-900/80 p-2.5 rounded-xl border border-teal-700 text-center sm:text-right">
            <span className="text-[10px] uppercase font-bold text-teal-300 block">Yoga Registration State</span>
            <div className="mt-0.5">
              <StatusBadge type="submission" value={summary?.submission?.status} />
            </div>
          </div>

          {!isLocked && (
            <button
              type="button"
              onClick={() => setIsSubmitConfirmOpen(true)}
              disabled={!summary || summary.stats.totalParticipants === 0}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md flex items-center gap-2 transition-colors"
            >
              <Send className="w-4 h-4" />
              Submit Final Yoga Entry
            </button>
          )}
        </div>
      </div>

      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-medium flex items-center gap-2 shadow-sm">
          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {summary?.submission?.status === 'submitted' && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div>
              <p className="font-bold text-sm text-emerald-950">Yoga Registration Officially Submitted</p>
              <p className="text-emerald-800 mt-0.5">
                Your Yoga entries were submitted on{' '}
                {new Date(summary.submission.submitted_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.
                Contact the Meet Admin at NIT Calicut if corrections are needed.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadYogaPdf}
              className="px-3 py-1.5 bg-white text-emerald-800 border border-emerald-300 rounded-lg font-semibold hover:bg-emerald-100/60 flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Yoga PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadYogaExcel}
              className="px-3 py-1.5 bg-white text-emerald-800 border border-emerald-300 rounded-lg font-semibold hover:bg-emerald-100/60 flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" /> Yoga Excel
            </button>
          </div>
        </div>
      )}

      {/* Quota & Stats Cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Men Yoga Quota</span>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {maleCount} <span className="text-base font-semibold text-slate-400">/ {maxMen}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {maleCount >= maxMen ? 'Men quota filled' : `${maxMen - maleCount} slot(s) remaining`}
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Women Yoga Quota</span>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {femaleCount} <span className="text-base font-semibold text-slate-400">/ {maxWomen}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {femaleCount >= maxWomen ? 'Women quota filled' : `${maxWomen - femaleCount} slot(s) remaining`}
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Yoga Manager & Staff</span>
            <div className="text-sm font-bold text-slate-900 mt-2">
              Manager: {managerCount}/1 • Staff: {staffCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Officials do not count toward participant quotas
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex border-b border-slate-200 gap-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveSubTab('participants')}
          className={`px-4 py-2.5 border-b-2 transition-colors ${
            activeSubTab === 'participants'
              ? 'border-teal-700 text-teal-800 font-bold bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Yoga Participants ({summary?.participants?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('officials')}
          className={`px-4 py-2.5 border-b-2 transition-colors ${
            activeSubTab === 'officials'
              ? 'border-teal-700 text-teal-800 font-bold bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Yoga Manager & Staff ({managerCount + staffCount})
        </button>
      </div>

      {activeSubTab === 'participants' ? (
        <>
          {/* Action Toolbar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              {!isLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingParticipant(null);
                    setIsModalOpen(true);
                  }}
                  disabled={maleCount >= maxMen && femaleCount >= maxWomen}
                  className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add Yoga Participant
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadYogaPdf}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                Yoga Entry List PDF
              </button>

              <button
                type="button"
                onClick={handleDownloadYogaExcel}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Yoga Excel (.xlsx)
              </button>
            </div>
          </div>

          {/* Participants Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Yoga Participant Roster</h3>
                <p className="text-xs text-slate-500">All fields (Name, Photo, Men/Women Category, DOB, Institute ID / Roll No) are mandatory.</p>
              </div>
              <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                {summary?.participants?.length || 0} Registered
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 uppercase font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Sl</th>
                    <th className="py-2.5 px-4">Participant Name & Photo</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Date of Birth</th>
                    <th className="py-2.5 px-4">Institute ID / Roll No</th>
                    {!isLocked && <th className="py-2.5 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={isLocked ? 5 : 6} className="py-8 text-center text-slate-400">Loading...</td>
                    </tr>
                  ) : !summary || summary.participants.length === 0 ? (
                    <tr>
                      <td colSpan={isLocked ? 5 : 6} className="py-10 text-center text-slate-400">
                        <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-semibold text-slate-600">No Yoga participants registered yet.</p>
                        <p className="text-xs text-slate-400 mt-1">Click "Add Yoga Participant" to register candidates.</p>
                      </td>
                    </tr>
                  ) : (
                    summary.participants.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <ParticipantAvatar
                              participantId={p.id}
                              photoPath={`/api/yoga/participants/${p.id}/photo`}
                              hasPhoto={p.hasPhoto}
                              name={p.name}
                              size="sm"
                              refreshKey={p.updated_at}
                            />
                            <span className="font-bold text-slate-900 text-sm">{p.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge type="gender" value={p.gender} />
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">{p.date_of_birth}</td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-800">{p.athlete_id}</td>
                        {!isLocked && (
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingParticipant(p);
                                  setIsModalOpen(true);
                                }}
                                className="p-1.5 text-slate-500 hover:text-teal-700 rounded hover:bg-slate-100"
                                title="Edit Yoga Participant"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                                title="Delete Yoga Participant"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <OfficialsPanel
          sport="yoga"
          nitId={user?.nitId}
          nits={summary?.nit ? [summary.nit] : []}
          isAdminView={false}
          isLocked={isLocked}
          onChanged={loadData}
        />
      )}

      <YogaParticipantModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingParticipant(null);
        }}
        participant={editingParticipant}
        nitId={user?.nitId}
        maleCount={maleCount}
        femaleCount={femaleCount}
        maxMen={maxMen}
        maxWomen={maxWomen}
        onSuccess={(res) => {
          notifySuccess(res.message);
          loadData();
        }}
      />

      <ConfirmModal
        isOpen={isSubmitConfirmOpen}
        onClose={() => setIsSubmitConfirmOpen(false)}
        onConfirm={handleSubmitFinalYoga}
        title="Submit Final Yoga Entry?"
        message="Are you sure you want to submit your institute's Yoga delegation? Ensure all participants and your 1 required Yoga Manager are complete. Once submitted, entries are locked unless reopened by the Meet Admin."
        confirmText="Confirm & Submit Yoga"
        loading={submitting}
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
    </div>
  );
}
