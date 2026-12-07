import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, AlertTriangle, X, Upload, Camera } from 'lucide-react';
import { api } from '../services/api';
import ParticipantAvatar from './ParticipantAvatar';

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png'];
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png'];

export default function YogaParticipantModal({
  isOpen,
  onClose,
  participant = null,
  nitId,
  maleCount = 0,
  femaleCount = 0,
  maxMen = 5,
  maxWomen = 5,
  onSuccess
}) {
  const isEdit = Boolean(participant);

  const [name, setName] = useState('');
  const [gender, setGender] = useState('M');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [athleteId, setAthleteId] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState(null);
  const [photoError, setPhotoError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    if (participant) {
      setName(String(participant.name || '').toUpperCase());
      setGender(participant.gender || 'M');
      setDateOfBirth(participant.date_of_birth || '');
      setAthleteId(String(participant.athlete_id || '').toUpperCase());
    } else {
      setName('');
      setGender(maleCount < maxMen ? 'M' : 'F');
      setDateOfBirth('');
      setAthleteId('');
    }
    setPhotoFile(null);
    setPhotoError(null);
    setError(null);

    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [participant, isOpen]);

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
      setPhotoError('Invalid file type. Only JPG, JPEG, or PNG passport-size photos are accepted.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Photo is too large. Maximum allowed file size is 2 MB.');
      e.target.value = '';
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  }

  const switchingToMaleFull = (!isEdit || participant?.gender !== 'M') && gender === 'M' && maleCount >= maxMen;
  const switchingToFemaleFull = (!isEdit || participant?.gender !== 'F') && gender === 'F' && femaleCount >= maxWomen;
  const quotaExceeded = switchingToMaleFull || switchingToFemaleFull;

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Participant Name is required.');
      return;
    }
    if (!dateOfBirth) {
      setError('Date of Birth is required.');
      return;
    }
    if (!athleteId.trim()) {
      setError('Institute ID / Roll No is required.');
      return;
    }
    if (!isEdit && !photoFile) {
      setError('Passport-size Photo is required for every Yoga participant.');
      return;
    }
    if (quotaExceeded) {
      setError(
        `Yoga quota reached: Maximum ${gender === 'M' ? maxMen : maxWomen} ${gender === 'M' ? 'Men' : 'Women'} participant(s) allowed per NIT.`
      );
      return;
    }

    const fd = new FormData();
    if (nitId) fd.append('nitId', String(nitId));
    fd.append('name', name.trim().toUpperCase());
    fd.append('gender', gender);
    fd.append('dateOfBirth', dateOfBirth);
    fd.append('athleteId', athleteId.trim().toUpperCase());
    if (photoFile) fd.append('photo', photoFile);

    setLoading(true);
    try {
      const res = isEdit
        ? await api.updateYogaParticipant(participant.id, fd)
        : await api.createYogaParticipant(fd);

      if (res.success) {
        onSuccess(res);
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to save Yoga participant.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 backdrop-blur-sm pt-10 bg-slate-900/60 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-h-[90vh] flex flex-col max-w-lg w-full border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 bg-teal-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-300" />
            <h3 className="font-semibold text-base">
              {isEdit ? `Edit Yoga Participant: ${participant.name}` : 'Register Yoga Participant'}
            </h3>
          </div>
          <button onClick={onClose} className="text-teal-200 hover:text-white p-1 rounded-lg">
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

          {/* Mandatory Photo Upload */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-4">
            <div className="flex-shrink-0">
              {photoPreviewUrl ? (
                <img
                  src={photoPreviewUrl}
                  alt="Preview"
                  className="w-20 h-24 object-cover rounded-md border-2 border-teal-600 shadow-sm bg-white"
                />
              ) : participant?.hasPhoto ? (
                <ParticipantAvatar
                  participantId={participant.id}
                  photoPath={`/api/yoga/participants/${participant.id}/photo`}
                  hasPhoto={true}
                  name={name || participant.name}
                  size="card"
                  refreshKey={participant.updated_at}
                />
              ) : (
                <div className="w-20 h-24 rounded-md border-2 border-dashed border-rose-300 bg-white flex flex-col items-center justify-center text-rose-400">
                  <Camera className="w-6 h-6 mb-1" />
                  <span className="text-[9px] font-bold uppercase tracking-wider text-center px-1">
                    Required *
                  </span>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Passport-Size Photograph *
              </div>
              <p className="text-[11px] text-slate-500">
                Mandatory for Yoga registration & ID cards. Upload JPG or PNG (max 2 MB).
              </p>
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
                <Upload className="w-3.5 h-3.5 text-teal-700" />
                {photoPreviewUrl || participant?.hasPhoto ? 'Replace Photo' : 'Upload Photo'}
              </button>
              {photoError && <p className="text-[11px] text-rose-600 font-semibold">{photoError}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Participant Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value.toUpperCase())}
                placeholder="e.g. SNEHA NAIR"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium uppercase focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Category * (Quotas — Men: {maleCount}/{maxMen} | Women: {femaleCount}/{maxWomen})
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGender('M')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition-colors ${
                    gender === 'M'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Men ({maleCount}/{maxMen})
                </button>
                <button
                  type="button"
                  onClick={() => setGender('F')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition-colors ${
                    gender === 'F'
                      ? 'bg-pink-600 text-white border-pink-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Women ({femaleCount}/{maxWomen})
                </button>
              </div>
              {quotaExceeded && (
                <p className="text-[11px] text-rose-600 font-semibold mt-1">
                  Quota reached for {gender === 'M' ? 'Men' : 'Women'} Yoga category.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Date of Birth *
              </label>
              <input
                type="date"
                required
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Institute ID / Roll No *
              </label>
              <input
                type="text"
                required
                value={athleteId}
                onChange={(e) => setAthleteId(e.target.value.toUpperCase())}
                placeholder="e.g. NITC-YOG-01"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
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
              disabled={loading || quotaExceeded}
              className="px-5 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm"
            >
              {loading ? 'Saving...' : isEdit ? 'Update Yoga Participant' : 'Register Participant'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
