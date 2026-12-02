import React, { useState, useEffect } from 'react';
import { Trophy, AlertCircle, X, Info } from 'lucide-react';
import { api } from '../services/api';

function getClientGenderRestrictionError(eventName, category) {
  const norm = (eventName || '').replace(/,/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (/^(3000|3\s*000)\s*m\b/.test(norm) && !norm.includes('steeple') && !norm.includes('walk') && category !== 'F') {
    return 'Category eligibility rule: 3000m is for Women (F) only.';
  }
  if (/\b100\s*m\s*hurdles?\b/.test(norm) && category !== 'F') {
    return 'Category eligibility rule: 100m Hurdles is for Women (F) only.';
  }
  if (/^(10000|10\s*000)\s*m\b/.test(norm) && !norm.includes('walk') && category !== 'M') {
    return 'Category eligibility rule: 10000m is for Men (M) only.';
  }
  if (/\b110\s*m\s*hurdles?\b/.test(norm) && category !== 'M') {
    return 'Category eligibility rule: 110m Hurdles is for Men (M) only.';
  }
  return null;
}

export default function EventModal({ isOpen, onClose, event = null, onSuccess }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('M');
  const [type, setType] = useState('individual');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (event) {
      setName(event.name || '');
      setCategory(event.category || 'M');
      setType(event.type || 'individual');
      setNotes(event.notes || '');
    } else {
      setName('');
      setCategory('M');
      setType('individual');
      setNotes('');
    }
    setError(null);
  }, [event, isOpen]);

  if (!isOpen) return null;

  const eligibilityWarning = getClientGenderRestrictionError(name, category);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return;

    if (eligibilityWarning) {
      setError(eligibilityWarning);
      return;
    }

    setLoading(true);
    setError(null);

    const payload = {
      name: name.trim(),
      category,
      type,
      notes: notes.trim() || null
    };

    try {
      let res;
      if (event) {
        res = await api.updateEvent(event.id, payload);
      } else {
        res = await api.createEvent(payload);
      }

      if (res.success) {
        onSuccess(res);
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to save event.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 backdrop-blur-md pt-10 bg-slate-900/60 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-h-[90vh] flex flex-col max-w-md w-full border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h3 className="font-semibold text-base">
              {event ? `Edit Event: ${event.name}` : 'Add Meet Event'}
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
              Event Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. 100m Sprint, 4x100m Relay"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-nitc-500 font-medium"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
              >
                <option value="M">Men (M)</option>
                <option value="F">Women (F)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                Event Type *
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
              >
                <option value="individual">Individual</option>
                <option value="relay">Relay</option>
              </select>
            </div>
          </div>

          {eligibilityWarning ? (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>{eligibilityWarning}</span>
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[11px] flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
              <span>
                3000m & 100m Hurdles are Women-only; 10000m & 110m Hurdles are Men-only. Additional events are ordered after the standard 16 events.
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
              Technical Notes / Rules (Optional)
            </label>
            <textarea
              rows="2"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Hurdle height 1.067m, 10 hurdles"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-nitc-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim() || Boolean(eligibilityWarning)}
              className="px-5 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
            >
              {loading ? 'Saving...' : event ? 'Update Event' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
