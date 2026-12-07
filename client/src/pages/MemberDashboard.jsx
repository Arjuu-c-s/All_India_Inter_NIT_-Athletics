import React, { useState, useEffect } from 'react';
import {
  Users, Download, Plus, Edit3, Trash2, CheckCircle2, AlertTriangle,
  Send, FileSpreadsheet, MapPin
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ParticipantModal from '../components/ParticipantModal';
import ParticipantAvatar from '../components/ParticipantAvatar';
import OfficialsPanel from '../components/OfficialsPanel';
import ConfirmModal from '../components/ConfirmModal';

export default function MemberDashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [events, setEvents] = useState([]);
  const [activeSubTab, setActiveSubTab] = useState('roster'); // roster | officials
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [isParticipantModalOpen, setIsParticipantModalOpen] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState(null);
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const [deleteCandidateTarget, setDeleteCandidateTarget] = useState(null);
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
      const [sumRes, evRes] = await Promise.all([
        api.getRegistrationSummary(user.nitId),
        api.getEvents()
      ]);

      if (sumRes.success) setSummary(sumRes);
      if (evRes.success) setEvents(evRes.events);
    } catch (err) {
      setError(err.message || 'Failed to load registration data.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitFinalRegistration() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.submitRegistration(user.nitId);
      if (res.success) {
        notifySuccess(res.message);
        loadData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
      setIsSubmitConfirmOpen(false);
    }
  }

  async function handleDeleteParticipant() {
    if (!deleteCandidateTarget) return;
    try {
      const res = await api.deleteParticipant(deleteCandidateTarget.id);
      if (res.success) {
        notifySuccess(res.message);
        loadData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteCandidateTarget(null);
    }
  }

  async function handleDownloadInstitutePdf() {
    try {
      const blob = await api.downloadInstitutePdf(user.nitId);
      const code = summary?.nit?.code || 'NIT';
      downloadBlob(blob, `${code}_Athletics_Entry_List.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadParticipantExcel() {
    try {
      const blob = await api.downloadParticipantExcel(user.nitId);
      const code = summary?.nit?.code || 'NIT';
      downloadBlob(blob, `${code}_Participants.xlsx`);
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
  const maxIndividualPerNit = summary?.settings?.maxIndividualPerNit ?? 2;
  const maxNonRelayPerCandidate = summary?.settings?.maxNonRelayPerCandidate ?? 3;
  const managerCount = summary?.stats?.managerCount ?? 0;
  const staffCount = summary?.stats?.staffCount ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Institute Header Banner */}
      <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
              ATHLETICS DELEGATION PORTAL • ALL INDIA INTER NIT ATHLETICS & YOGA 2026-27
            </span>
            <span className="text-slate-400 text-xs">Code: {summary?.nit?.code}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
            {summary?.nit?.name || user?.nitName}
          </h1>
          <div className="flex items-center gap-4 text-xs text-slate-300 mt-1">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              {summary?.nit?.city}, {summary?.nit?.state}
            </span>
            <span>•</span>
            <span>User ID: <span className="font-mono text-amber-300 font-bold">{user?.username}</span></span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700 text-center sm:text-right">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Athletics State</span>
            <div className="mt-0.5">
              <StatusBadge type="submission" value={summary?.submission?.status} />
            </div>
          </div>

          {!isLocked && (
            <button
              type="button"
              onClick={() => setIsSubmitConfirmOpen(true)}
              disabled={!summary || summary.stats.totalAthletes === 0}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md flex items-center gap-2 transition-colors"
            >
              <Send className="w-4 h-4" />
              Submit Final Entry
            </button>
          )}
        </div>
      </div>

      {/* Notifications */}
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

      {/* Locked Notice if submitted */}
      {summary?.submission?.status === 'submitted' && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div>
              <p className="font-bold text-sm text-emerald-950">Athletics Registration Officially Submitted</p>
              <p className="text-emerald-800 mt-0.5">
                Your entries were submitted on{' '}
                {new Date(summary.submission.submitted_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.
                Further modifications are locked. Contact the Meet Admin at NIT Calicut if corrections are needed.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadInstitutePdf}
            className="px-3.5 py-1.5 bg-white text-emerald-800 border border-emerald-300 rounded-lg font-semibold hover:bg-emerald-100/60 transition-colors shadow-sm flex items-center gap-1.5 flex-shrink-0"
          >
            <Download className="w-4 h-4" />
            Download Entry Roster PDF
          </button>
        </div>
      )}

      {/* Stats Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Athletes</span>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{summary.stats.totalAthletes}</div>
            <div className="text-[11px] text-slate-500 mt-1">
              Men: {summary.stats.maleAthletes} | Women: {summary.stats.femaleAthletes}
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Event Entries</span>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{summary.stats.totalEntries}</div>
            <div className="text-[11px] text-slate-500 mt-1">Individual + Relays</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Athletics Officials</span>
            <div className="text-sm font-bold text-slate-900 mt-2">
              Manager: {managerCount}/1 • Staff: {staffCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">1 Manager required before submit</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Rule Limits</span>
            <div className="text-xs font-semibold text-slate-800 mt-1.5 space-y-0.5">
              <div>• Max {maxIndividualPerNit} candidate{maxIndividualPerNit === 1 ? '' : 's'} per ind. event</div>
              <div>• Max {maxNonRelayPerCandidate} non-relay event{maxNonRelayPerCandidate === 1 ? '' : 's'} per candidate</div>
              <div>• Relay teams: 4 to 6 equal athletes</div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tabs: Roster vs Manager & Staff */}
      <div className="flex border-b border-slate-200 gap-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveSubTab('roster')}
          className={`px-4 py-2.5 border-b-2 transition-colors ${
            activeSubTab === 'roster'
              ? 'border-nitc-600 text-nitc-700 font-bold bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Athletics Roster ({summary?.participants?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('officials')}
          className={`px-4 py-2.5 border-b-2 transition-colors ${
            activeSubTab === 'officials'
              ? 'border-nitc-600 text-nitc-700 font-bold bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Athletics Manager & Staff ({managerCount + staffCount})
        </button>
      </div>

      {activeSubTab === 'roster' ? (
        <>
          {/* Action Toolbar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {!isLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingParticipant(null);
                    setIsParticipantModalOpen(true);
                  }}
                  className="px-3.5 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add Athlete
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadInstitutePdf}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-nitc-600" />
                Print Entry PDF
              </button>

              <button
                type="button"
                onClick={handleDownloadParticipantExcel}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Participant Excel (.xlsx)
              </button>
            </div>
          </div>

          {/* Participant Roster Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Institute Athlete Roster</h3>
                <p className="text-xs text-slate-500">Registered candidates, photos, Bib Numbers, and selected athletic events</p>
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
                    <th className="py-2.5 px-4">Bib No.</th>
                    <th className="py-2.5 px-4">Candidate Full Name</th>
                    <th className="py-2.5 px-4">Cat.</th>
                    <th className="py-2.5 px-4">Institute ID / Roll No</th>
                    <th className="py-2.5 px-4">Registered Events</th>
                    <th className="py-2.5 px-4 text-center">Quota Status</th>
                    {!isLocked && <th className="py-2.5 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={isLocked ? 7 : 8} className="py-8 text-center text-slate-400">Loading...</td>
                    </tr>
                  ) : !summary || summary.participants.length === 0 ? (
                    <tr>
                      <td colSpan={isLocked ? 7 : 8} className="py-10 text-center text-slate-400">
                        <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-semibold text-slate-600">No participants registered yet.</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Click "Add Athlete" to register candidates and select their athletic events.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    summary.participants.map((p, idx) => {
                      const candidateMax = p.maxNonRelay ?? maxNonRelayPerCandidate;
                      const indCount = p.individual_count || 0;
                      const atLimit = indCount >= candidateMax;
                      const nearLimit = candidateMax > 1 && indCount === candidateMax - 1;

                      return (
                        <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-3 px-4">
                            <StatusBadge type="bib" value={p.chess_number} />
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <ParticipantAvatar
                                participantId={p.id}
                                hasPhoto={p.hasPhoto}
                                name={p.name}
                                size="sm"
                                refreshKey={p.updated_at}
                              />
                              <div>
                                <span className="font-bold text-slate-900 text-sm">{p.name}</span>
                                {p.date_of_birth && (
                                  <div className="text-[11px] text-slate-500">DOB: {p.date_of_birth}</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge type="gender" value={p.gender} />
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600">
                            {p.athlete_id || '—'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-slate-800 font-medium max-w-md">
                              {p.event_names || <span className="text-slate-400 italic">No events selected</span>}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {atLimit ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                {indCount}/{candidateMax} Events
                              </span>
                            ) : nearLimit ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-800 border border-blue-200">
                                {indCount}/{candidateMax} Events
                              </span>
                            ) : (
                              <span className="font-medium text-slate-700">
                                {indCount}/{candidateMax} Indiv
                              </span>
                            )}
                          </td>
                          {!isLocked && (
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingParticipant(p);
                                    setIsParticipantModalOpen(true);
                                  }}
                                  className="p-1.5 text-slate-500 hover:text-nitc-600 rounded hover:bg-slate-100"
                                  title="Edit Athlete"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteCandidateTarget(p)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                                  title="Delete Athlete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <OfficialsPanel
          sport="athletics"
          nitId={user?.nitId}
          nits={summary?.nit ? [summary.nit] : []}
          isAdminView={false}
          isLocked={isLocked}
          onChanged={loadData}
        />
      )}

      {/* Modals */}
      <ParticipantModal
        isOpen={isParticipantModalOpen}
        participant={editingParticipant}
        nitId={user?.nitId}
        allEvents={events}
        maxNonRelay={maxNonRelayPerCandidate}
        maxPerNit={maxIndividualPerNit}
        onClose={() => {
          setIsParticipantModalOpen(false);
          setEditingParticipant(null);
        }}
        onSuccess={(res) => {
          notifySuccess(res.message);
          loadData();
        }}
      />

      <ConfirmModal
        isOpen={isSubmitConfirmOpen}
        onClose={() => setIsSubmitConfirmOpen(false)}
        onConfirm={handleSubmitFinalRegistration}
        title="Submit Final Athletics Registration?"
        message="Are you sure you want to finalize and submit your institute's Athletics entries? Ensure all entered relay teams have 4 to 6 athletes and your 1 required Athletics Manager (name, phone, photo) has been added. Once submitted, entries are locked."
        confirmText="Confirm & Submit"
        loading={submitting}
      />

      <ConfirmModal
        isOpen={Boolean(deleteCandidateTarget)}
        onClose={() => setDeleteCandidateTarget(null)}
        onConfirm={handleDeleteParticipant}
        title={`Remove ${deleteCandidateTarget?.name}?`}
        message="Are you sure you want to remove this athlete and all their event registrations?"
        confirmText="Remove"
        isDanger={true}
      />
    </div>
  );
}
