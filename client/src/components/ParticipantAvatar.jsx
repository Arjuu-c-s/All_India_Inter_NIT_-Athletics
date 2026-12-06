import React, { useState, useEffect } from 'react';
import { User } from 'lucide-react';
import { getAuthHeaders } from '../services/api';

/**
 * Displays an authenticated passport-size photo (from any secure API endpoint)
 * or a clean silhouette placeholder when no photo has been uploaded.
 */
export default function ParticipantAvatar({
  participantId,
  hasPhoto,
  photoPath = null,
  name = 'Athlete',
  size = 'sm', // 'sm' | 'md' | 'card'
  refreshKey = ''
}) {
  const [objectUrl, setObjectUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  const resolvedUrl = photoPath || (participantId ? `/api/participants/${participantId}/photo` : null);

  useEffect(() => {
    let active = true;
    let currentUrl = null;

    if (!resolvedUrl || !hasPhoto) {
      setObjectUrl(null);
      setFailed(false);
      return;
    }

    async function fetchPhoto() {
      try {
        const res = await fetch(resolvedUrl, {
          headers: getAuthHeaders(false)
        });
        if (!res.ok) throw new Error('Photo load failed');
        const blob = await res.blob();
        if (!active) return;
        currentUrl = URL.createObjectURL(blob);
        setObjectUrl(currentUrl);
        setFailed(false);
      } catch (e) {
        if (active) {
          setObjectUrl(null);
          setFailed(true);
        }
      }
    }

    fetchPhoto();

    return () => {
      active = false;
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [resolvedUrl, hasPhoto, refreshKey]);

  const sizeClasses = {
    sm: 'w-8 h-10 rounded',
    md: 'w-16 h-20 rounded-lg',
    card: 'w-20 h-24 rounded-md'
  };

  const iconClasses = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    card: 'w-8 h-8'
  };

  if (objectUrl && !failed) {
    return (
      <img
        src={objectUrl}
        alt={`${name} passport photo`}
        className={`${sizeClasses[size] || sizeClasses.sm} object-cover border border-slate-300 bg-slate-100 flex-shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClasses[size] || sizeClasses.sm} border border-slate-300 bg-slate-100 text-slate-400 flex flex-col items-center justify-center flex-shrink-0 select-none`}
      title="No passport photo uploaded"
    >
      <User className={iconClasses[size] || iconClasses.sm} />
      {size === 'card' && (
        <span className="text-[8px] font-bold uppercase tracking-wider text-slate-500 mt-1">
          No Photo
        </span>
      )}
    </div>
  );
}
