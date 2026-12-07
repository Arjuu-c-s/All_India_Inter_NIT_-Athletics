import React, { useState, useEffect, useRef } from 'react';
import { User, AlertTriangle, X, Upload, Camera } from 'lucide-react';
import { api } from '../services/api';
import ParticipantAvatar from './ParticipantAvatar';

const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png'];
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png'];

function isEventEligibleForGender(eventName, gender) {
  const norm = (eventName || '').replace(/,/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (/^(3000|3\s*000)\s*m\b/.test(norm) && !norm.includes('steeple') && !norm.includes('walk')) {
    return gender === 'F';
  }
  if (/\b100\s*m\s*hurdles?\b/.test(norm)) {
    return gender === 'F';
  }
  if (/^(10000|10\s*000)\s*m\b/.test(norm) && !norm.includes('walk')) {
    return gender === 'M';
  }
  if (/\b110\s*m\s*hurdles?\b/.test(norm)) {
    return gender === 'M';
  }
  return true;
}

export default function ParticipantModal({
  isOpen,
  onClose,
  participant = null, // if null -> Create, if set -> Edit
  nitId,
  allEvents = [],
  maxNonRelay = 3,
  maxPerNit = 2,
  onSuccess
}) {
  const [name, setName] = useState('');
  const [gender, setGender] = useState('M');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [athleteId, setAthleteId] = useState('');
  const [selectedEvents, setSelectedEvents] = useState([]); // array of { eventId }
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState(null);
  const [photoError, setPhotoError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (participant) {
      setName(String(participant.name || '').toUpperCase());
      setGender(participant.gender || 'M');
      setDateOfBirth(participant.date_of_birth || '');
      setAthleteId(String(participant.athlete_id || '').toUpperCase());
      setSelectedEvents(
        (participant.events || []).map((e) => ({
          eventId: e.eventId || e.id
        }))
      );
    } else {
      setName('');
      setGender('M');
      setDateOfBirth('');
      setAthleteId('');
      setSelectedEvents([]);
    }
    setPhotoFile(null);
    setPhotoError(null);
    setError(null);

    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [participant, isOpen]);

  useEffect(() => {
    if (!isOpen && photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const limitCount = Number.isFinite(Number(maxNonRelay)) && Number(maxNonRelay) >= 1 ? Number(maxNonRelay) : 3;
  const nitLimitCount = Number.isFinite(Number(maxPerNit)) && Number(maxPerNit) >= 1 ? Number(maxPerNit) : 2;

  // Filter events strictly by candidate's M/F category and gender eligibility rules
  const availableEvents = allEvents.filter(
    (e) => e.category === gender && isEventEligibleForGender(e.name, gender)
  );
  const individualEvents = availableEvents.filter((e) => e.type === 'individual');
  const relayEvents = availableEvents.filter((e) => e.type === 'relay');

  // Calculate selected counts
  const selectedEventObjs = selectedEvents
    .map((s) => allEvents.find((e) => e.id === s.eventId))
    .filter(Boolean);

  const selectedIndividualCount = selectedEventObjs.filter((e) => e.type === 'individual').length;

  function handlePhotoSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setPhotoError(null);
    const lowerName = (file.name || '').toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = ALLOWED_MIME_TYPES.includes(file.type);

    if (!hasValidExt || !hasValidMime) {
      setPhotoError('Invalid file type. Only JPG, JPEG, or PNG passport-size photos are accepted.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Photo is too large. Maximum allowed file size is 2 MB.');
      e.target.value = '';
      return;
    }

    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }

    const url = URL.createObjectURL(file);
    setPhotoFile(file);
    setPhotoPreviewUrl(url);
  }

  function toggleIndividualEvent(eventId) {
    const isSelected = selectedEvents.some((s) => s.eventId === eventId);
    if (isSelected) {
      setSelectedEvents(selectedEvents.filter((s) => s.eventId !== eventId));
      setError(null);
    } else {
      if (selectedIndividualCount >= limitCount) {
        setError(`Limit Reached: A candidate may participate in at most ${limitCount} non-relay event(s).`);
        return;
      }
      setError(null);
      setSelectedEvents([...selectedEvents, { eventId }]);
    }
  }

  function toggleRelayEvent(eventId) {
    const isSelected = selectedEvents.some((s) => s.eventId === eventId);
    if (isSelected) {
      setSelectedEvents(selectedEvents.filter((s) => s.eventId !== eventId));
    } else {
      setSelectedEvents([...selectedEvents, { eventId }]);
    }
  }

  function handleGenderChange(newGender) {
    setGender(newGender);
    setSelectedEvents([]);
    setError(null);
  }

  const hasVisiblePhoto = Boolean(photoPreviewUrl || participant?.hasPhoto);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim().toUpperCase();
    const cleanAthleteId = athleteId.trim().toUpperCase();

    if (!cleanName) {
      setError('Participant Name is required.');
      return;
    }
    if (!dateOfBirth) {
      setError('Date of Birth is required.');
      return;
    }
    if (!cleanAthleteId) {
      setError('Institute ID / Roll No is required.');
      return;
    }
    if (!hasVisiblePhoto) {
      setError('Passport-size Photo is required for every Athletics participant.');
      return;
    }

    setLoading(true);

    const formData = new FormData();
    if (nitId) {
      formData.append('nitId', String(nitId));
    }
    formData.append('name', cleanName);
    formData.append('gender', gender);
    formData.append('dateOfBirth', dateOfBirth);
    formData.append('athleteId', cleanAthleteId);
    formData.append('eventSelections', JSON.stringify(selectedEvents));

    if (photoFile) {
      formData.append('photo', photoFile);
    }

    try {
      let res;
      if (participant) {
        res = await api.updateParticipant(participant.id, formData);
      } else {
        res = await api.createParticipant(formData);
      }

      if (res.success) {
        onSuccess(res);
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to save candidate.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 backdrop-blur-sm pt-10 bg-slate-900/60 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-h-[90vh] flex flex-col max-w-2xl w-full border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-amber-400" />
            <h3 className="font-semibold text-base">
              {participant ? `Edit Candidate: ${participant.name}` : 'Register New Candidate'}
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Mandatory Passport Photo Upload */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center gap-4">
            <div className="flex-shrink-0">
              {photoPreviewUrl ? (
                <img
                  src={photoPreviewUrl}
                  alt="Selected passport preview"
                  className="w-20 h-24 object-cover rounded-md border-2 border-nitc-500 shadow-sm bg-white"
                />
              ) : participant?.hasPhoto ? (
                <ParticipantAvatar
                  participantId={participant.id}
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

            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Passport-Size Photograph *
              </div>
              <p className="text-[11px] text-slate-500">
                Mandatory for registration & ID Cards. Upload a clear passport-size JPG or PNG (max 2 MB).
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                onChange={handlePhotoSelect}
                className="hidden"
              />

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-nitc-600" />
                  {hasVisiblePhoto ? 'Replace Photo' : 'Upload Photo'}
                </button>

                {photoFile && (
                  <span className="text-[11px] font-mono text-emerald-700 font-medium">
                    {photoFile.name} ({Math.round(photoFile.size / 1024)} KB)
                  </span>
                )}
              </div>

              {photoError && (
                <p className="text-[11px] text-rose-600 font-semibold">{photoError}</p>
              )}
            </div>
          </div>

          {/* Personal Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                Candidate Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value.toUpperCase())}
                placeholder="e.g. RAHUL SHARMA"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-nitc-500 font-medium uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                Category / Gender *
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleGenderChange('M')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition-colors ${
                    gender === 'M'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Men (M)
                </button>
                <button
                  type="button"
                  onClick={() => handleGenderChange('F')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition-colors ${
                    gender === 'F'
                      ? 'bg-pink-600 text-white border-pink-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Women (F)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                Date of Birth *
              </label>
              <input
                type="date"
                required
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-nitc-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                Institute ID / Roll No *
              </label>
              <input
                type="text"
                required
                value={athleteId}
                onChange={(e) => setAthleteId(e.target.value.toUpperCase())}
                placeholder="e.g. NITC-24-ATH-01"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-nitc-500"
              />
            </div>
          </div>

          {/* Individual Events Selection */}
          <div className="pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2 gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Individual Events ({gender === 'M' ? 'Men' : 'Women'})
                </span>
                <p className="text-[11px] text-slate-500">
                  Rule: Max {limitCount} non-relay event{limitCount === 1 ? '' : 's'} per candidate & max {nitLimitCount} candidate{nitLimitCount === 1 ? '' : 's'} per NIT in each event.
                </p>
              </div>
              <div
                className={`text-xs font-bold px-2.5 py-1 rounded-md border flex-shrink-0 ${
                  selectedIndividualCount >= limitCount
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : limitCount > 1 && selectedIndividualCount === limitCount - 1
                    ? 'bg-blue-100 text-blue-800 border-blue-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {selectedIndividualCount} / {limitCount} selected
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto p-1">
              {individualEvents.map((ev) => {
                const isSelected = selectedEvents.some((s) => s.eventId === ev.id);
                const disabledUnchecked = !isSelected && selectedIndividualCount >= limitCount;
                return (
                  <label
                    key={ev.id}
                    className={`flex items-center gap-2 p-2 rounded-lg border text-xs transition-colors ${
                      isSelected
                        ? 'bg-blue-50 border-blue-400 text-blue-900 font-semibold cursor-pointer'
                        : disabledUnchecked
                        ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-70'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleIndividualEvent(ev.id)}
                      className="rounded text-nitc-600 focus:ring-nitc-500"
                    />
                    <span className="truncate">{ev.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Relay Events Selection */}
          <div className="pt-2 border-t border-slate-200">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Relay Events (Does NOT count toward the {limitCount}-event limit)
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Each relay team must have at least 4 and at most 6 equal athletes before final submission.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
              {relayEvents.map((rev) => {
                const isSelected = selectedEvents.some((s) => s.eventId === rev.id);

                return (
                  <label
                    key={rev.id}
                    className={`flex items-center justify-between gap-2 p-3 rounded-lg border cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-amber-50 border-amber-400 text-amber-950 font-semibold'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRelayEvent(rev.id)}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{rev.name}</div>
                        <div className="text-[10px] text-slate-500">Relay Team Member (4–6/team)</div>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Actions */}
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
              disabled={loading || !name.trim() || !dateOfBirth || !athleteId.trim() || !hasVisiblePhoto}
              className="px-5 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
            >
              {loading ? 'Saving Candidate...' : participant ? 'Update Candidate' : 'Register Candidate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
