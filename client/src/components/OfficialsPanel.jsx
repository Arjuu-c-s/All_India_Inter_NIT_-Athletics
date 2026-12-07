import React, { useState, useEffect, useRef } from 'react';
import {
  UserCheck, Plus, Edit3, Trash2, Upload, Camera, Phone, AlertTriangle,
  CheckCircle2, Download, Printer, BadgeCheck, X
} from 'lucide-react';
import { api } from '../services/api';
import ParticipantAvatar from './ParticipantAvatar';
import UnifiedIdCard from './UnifiedIdCard';
import ConfirmModal from './ConfirmModal';

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png'];
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png'];

function OfficialModal({
  isOpen,
  onClose,
  sport,
  nitId,
  official = null,
  hasManagerAlready = false,
  onSuccess
}) {
  const isEdit = Boolean(official);
  const [role, setRole] = useState('manager');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState(null);
  const [photoError, setPhotoError] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    if (official) {
      setRole(official.role || 'staff');
      setName(String(official.name || '').toUpperCase());
      setPhone(official.phone || '');
    } else {
      setRole(hasManagerAlready ? 'staff' : 'manager');
      setName('');
      setPhone('');
    }
    setPhotoFile(null);
    setPhotoError(null);
    setError(null);

    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [official, isOpen, hasManagerAlready]);

  useEffect(() => {
    if (!isOpen && photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  function handlePhotoSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);

    const lower = (file.name || '').toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    const validMime = ALLOWED_MIME_TYPES.includes(file.type);
    if (!validExt || !validMime) {
      setPhotoError('Only JPG, JPEG, or PNG passport-size photos are accepted.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Photo size exceeds the 2 MB maximum limit.');
      e.target.value = '';
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim().toUpperCase();
    const cleanPhone = phone.trim();
    const digits = cleanPhone.replace(/\D/g, '');

    if (!cleanName) {
      setError('Full Name is required.');
      return;
    }
    if (!cleanPhone || digits.length < 7) {
      setError('A valid Phone Number (at least 7 digits) is required.');
      return;
    }
    if (!isEdit && !photoFile) {
      setError('Passport-size Photo is required for every Manager and Staff member.');
      return;
    }

    const fd = new FormData();
    fd.append('nitId', String(nitId));
    fd.append('sport', sport);
    fd.append('role', role);
    fd.append('name', cleanName);
    fd.append('phone', cleanPhone);
    if (photoFile) {
      fd.append('photo', photoFile);
    }

    setLoading(true);
    try {
      const res = isEdit
        ? await api.updateOfficial(official.id, fd)
        : await api.createOfficial(fd);
      if (res.success) {
        onSuccess(res);
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to save official.');
    } finally {
      setLoading(false);
    }
  }

  const canSelectManager = !hasManagerAlready || (isEdit && official?.role === 'manager');

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 backdrop-blur-sm pt-10 bg-slate-900/60 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-h-[90vh] flex flex-col max-w-md w-full border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-amber-400" />
            <h3 className="font-semibold text-base">
              {isEdit
                ? `Edit ${sport === 'yoga' ? 'Yoga' : 'Athletics'} ${official.role === 'manager' ? 'Manager' : 'Staff'}`
                : `Add ${sport === 'yoga' ? 'Yoga' : 'Athletics'} Manager / Staff`}
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Role */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Designation *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canSelectManager}
                onClick={() => setRole('manager')}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition-colors ${
                  role === 'manager'
                    ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed'
                }`}
              >
                Manager {canSelectManager ? '(Required: 1)' : '(Already Added)'}
              </button>
              <button
                type="button"
                onClick={() => setRole('staff')}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition-colors ${
                  role === 'staff'
                    ? 'bg-nitc-700 text-white border-nitc-700 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                Staff (Coach / Support)
              </button>
            </div>
          </div>

          {/* Photo Required */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-4">
            <div className="flex-shrink-0">
              {photoPreviewUrl ? (
                <img
                  src={photoPreviewUrl}
                  alt="Preview"
                  className="w-20 h-24 object-cover rounded-md border-2 border-nitc-500 bg-white"
                />
              ) : official?.hasPhoto ? (
                <ParticipantAvatar
                  participantId={official.id}
                  photoPath={`/api/officials/${official.id}/photo`}
                  hasPhoto={true}
                  name={name || official.name}
                  size="card"
                  refreshKey={official.updated_at}
                />
              ) : (
                <div className="w-20 h-24 rounded-md border-2 border-dashed border-rose-300 bg-white flex flex-col items-center justify-center text-rose-400">
                  <Camera className="w-6 h-6 mb-1" />
                  <span className="text-[9px] font-bold uppercase text-center px-1">Required *</span>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Passport Photo *
              </div>
              <p className="text-[11px] text-slate-500">JPG or PNG, max 2 MB. Required for all officials.</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                onChange={handlePhotoSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <Upload className="w-3.5 h-3.5 text-nitc-600" />
                {photoPreviewUrl || official?.hasPhoto ? 'Replace Photo' : 'Upload Photo'}
              </button>
              {photoError && <p className="text-[11px] text-rose-600 font-semibold">{photoError}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value.toUpperCase())}
              placeholder="e.g. DR. RAMESH KUMAR"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium uppercase focus:outline-none focus:ring-2 focus:ring-nitc-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +91 9876543210"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-nitc-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm"
            >
              {loading ? 'Saving...' : isEdit ? 'Save Changes' : 'Save Official'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Reusable Manager & Staff management + ID Cards panel for both Athletics and Yoga.
 */
export default function OfficialsPanel({
  sport = 'athletics',
  nitId = null,
  nits = [],
  isAdminView = false,
  isLocked = false,
  onChanged
}) {
  const [selectedNitId, setSelectedNitId] = useState(nitId ? String(nitId) : (nits[0]?.id ? String(nits[0].id) : ''));
  const [officials, setOfficials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [showCardsView, setShowCardsView] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOfficial, setEditingOfficial] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const effectiveNitId = isAdminView ? selectedNitId : String(nitId || '');

  useEffect(() => {
    if (!isAdminView && nitId) {
      setSelectedNitId(String(nitId));
    } else if (isAdminView && !selectedNitId && nits.length > 0) {
      setSelectedNitId(String(nits[0].id));
    }
  }, [nitId, nits, isAdminView]);

  useEffect(() => {
    if (effectiveNitId) {
      loadOfficials();
    }
  }, [effectiveNitId, sport]);

  async function loadOfficials() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getOfficials({ sport, nitId: effectiveNitId });
      if (res.success) {
        setOfficials(res.officials || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const res = await api.deleteOfficial(deleteTarget.id);
      if (res.success) {
        setSuccess(res.message);
        setTimeout(() => setSuccess(null), 3500);
        await loadOfficials();
        if (onChanged) onChanged();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteTarget(null);
    }
  }

  async function handleDownloadBatchCardsPdf() {
    if (!effectiveNitId) return;
    try {
      const blob = await api.downloadOfficialInstituteIdCardsPdf(effectiveNitId, sport);
      const nit = nits.find((n) => String(n.id) === String(effectiveNitId));
      const code = nit?.code || 'NIT';
      const sportTag = sport === 'yoga' ? 'Yoga' : 'Athletics';
      downloadBlob(blob, `${code}_${sportTag}_Officials_ID_Cards.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadSingleCardPdf(official) {
    try {
      const blob = await api.downloadOfficialIdCardPdf(official.id);
      const safeName = (official.name || 'Official').replace(/[^a-zA-Z0-9]/g, '_');
      downloadBlob(blob, `ID_Card_${official.role}_${safeName}_${official.id}.pdf`);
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

  const managerRecord = officials.find((o) => o.role === 'manager');
  const staffRecords = officials.filter((o) => o.role === 'staff');
  const currentNit = nits.find((n) => String(n.id) === String(effectiveNitId));
  const sportLabel = sport === 'yoga' ? 'Yoga' : 'Athletics';

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200 no-print">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {sportLabel} Team Manager & Staff
          </h3>
          <p className="text-xs text-slate-500">
            Each NIT must have <strong>exactly 1 {sportLabel} Manager</strong> and 0 or more Staff members. Name, phone number, and photo are mandatory for all officials (do not count toward participant quotas).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdminView && (
            <>
              <button
                type="button"
                onClick={() => setShowCardsView((v) => !v)}
                disabled={officials.length === 0}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <BadgeCheck className="w-3.5 h-3.5 text-amber-600" />
                {showCardsView ? 'Table View' : 'View ID Cards'}
              </button>

              {showCardsView && officials.length > 0 && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Cards
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadBatchCardsPdf}
                disabled={officials.length === 0}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                Official ID Cards PDF
              </button>
            </>
          )}

          {!isLocked && (
            <button
              type="button"
              onClick={() => {
                setEditingOfficial(null);
                setIsModalOpen(true);
              }}
              className="px-3.5 py-2 bg-nitc-600 hover:bg-nitc-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add {managerRecord ? 'Staff' : 'Manager / Staff'}
            </button>
          )}
        </div>
      </div>

      {/* Admin Institute Selector */}
      {isAdminView && (
        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs no-print">
          <div className="flex-1 max-w-md">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Select Institute</label>
            <select
              value={effectiveNitId}
              onChange={(e) => setSelectedNitId(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white font-medium"
            >
              {nits.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.code})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded-md font-bold border ${
                managerRecord
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              Manager: {managerRecord ? '1 / 1' : '0 / 1 (Missing)'}
            </span>
            <span className="px-2.5 py-1 rounded-md font-bold bg-slate-100 text-slate-700 border border-slate-200">
              Staff: {staffRecords.length}
            </span>
          </div>
        </div>
      )}

      {!isAdminView && !managerRecord && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2 no-print">
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <span>
            <strong>Manager Required:</strong> You must add exactly one {sportLabel} Manager (name, phone number, and photo) before final submission.
          </span>
        </div>
      )}

      {success && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2 no-print">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 no-print">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs text-slate-500">Loading {sportLabel} officials...</div>
      ) : officials.length === 0 ? (
        <div className="py-8 text-center text-slate-400 border border-dashed border-slate-300 rounded-xl">
          <UserCheck className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-600">No {sportLabel} Manager or Staff added yet.</p>
          <p className="text-xs text-slate-400 mt-1">
            Add 1 Manager (required) and optional Staff members with name, phone number, and passport photo.
          </p>
        </div>
      ) : isAdminView && showCardsView ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {officials.map((o) => (
            <UnifiedIdCard
              key={o.id}
              record={o}
              nit={currentNit || { name: o.nit_name, short_name: o.nit_short_name, code: o.nit_code }}
              cardType="official"
              sportLabel={sportLabel}
              photoUrl={`/api/officials/${o.id}/photo`}
              onDownloadPdf={handleDownloadSingleCardPdf}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 uppercase font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4">Designation</th>
                <th className="py-2.5 px-4">Photo & Name</th>
                <th className="py-2.5 px-4">Phone Number</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {officials.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        o.role === 'manager'
                          ? 'bg-slate-900 text-amber-400'
                          : 'bg-blue-50 text-blue-800 border border-blue-200'
                      }`}
                    >
                      {o.role === 'manager' ? 'Manager' : 'Staff'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <ParticipantAvatar
                        participantId={o.id}
                        photoPath={`/api/officials/${o.id}/photo`}
                        hasPhoto={o.hasPhoto}
                        name={o.name}
                        size="sm"
                        refreshKey={o.updated_at}
                      />
                      <span className="font-bold text-slate-900 text-sm">{o.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {o.phone}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {isAdminView && (
                        <button
                          type="button"
                          onClick={() => handleDownloadSingleCardPdf(o)}
                          className="p-1.5 text-slate-500 hover:text-amber-700 rounded hover:bg-amber-50"
                          title="Download ID Card PDF"
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!isLocked && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOfficial(o);
                              setIsModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-nitc-600 rounded hover:bg-slate-100"
                            title="Edit Official"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(o)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                            title="Remove Official"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <OfficialModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingOfficial(null);
        }}
        sport={sport}
        nitId={effectiveNitId}
        official={editingOfficial}
        hasManagerAlready={Boolean(managerRecord)}
        onSuccess={async (res) => {
          setSuccess(res.message);
          setTimeout(() => setSuccess(null), 3500);
          await loadOfficials();
          if (onChanged) onChanged();
        }}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={`Remove ${deleteTarget?.name}?`}
        message={`Are you sure you want to remove this ${sportLabel} ${deleteTarget?.role === 'manager' ? 'Manager' : 'Staff member'}?`}
        confirmText="Remove"
        isDanger={true}
      />
    </div>
  );
}
