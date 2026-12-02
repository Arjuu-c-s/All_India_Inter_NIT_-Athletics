import React, { useState, useEffect } from 'react';
import { Award, Hash, Zap, AlertCircle, X } from 'lucide-react';
import { api } from '../services/api';

export default function ChessNumberModal({
  isOpen,
  onClose,
  participant = null, // if null, bulk mode
  nits = [],
  onSuccess
}) {
  const [bibNumber, setBibNumber] = useState(participant?.chess_number || '');
  const [strategy, setStrategy] = useState('institute_prefix');
  const [startNumber, setStartNumber] = useState(101);
  const [prefix, setPrefix] = useState('');
  const [selectedNitId, setSelectedNitId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setBibNumber(participant?.chess_number || '');
    setError(null);
  }, [participant, isOpen]);

  if (!isOpen) return null;

  async function handleSingleSubmit(e) {
    e.preventDefault();
    if (!participant) return;

    setLoading(true);
    setError(null);

    try {
      const res = await api.assignBibNumber(participant.id, bibNumber);
      if (res.success) {
        onSuccess(res);
        handleClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to assign Bib Number.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBulkSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await api.bulkAssignBibNumbers({
        strategy,
        startNumber: parseInt(startNumber, 10),
        prefix,
        nitId: selectedNitId ? parseInt(selectedNitId, 10) : null
      });

      if (res.success) {
        onSuccess(res);
        handleClose();
      }
    } catch (err) {
      setError(err.message || 'Bulk Bib Number assignment failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setError(null);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 backdrop-blur-md pt-10 bg-slate-900/60 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-h-[90vh] flex flex-col max-w-md w-full border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <h3 className="font-semibold text-base">
              {participant ? 'Assign / Edit Bib Number' : 'Auto-Allocate Bib Numbers'}
            </h3>
          </div>
          <button onClick={handleClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {participant ? (
            <form onSubmit={handleSingleSubmit} className="space-y-4">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                <div className="text-slate-500">Candidate</div>
                <div className="font-bold text-slate-900 text-sm">{participant.name}</div>
                <div className="text-slate-600">
                  {participant.nit_short_name || participant.nit_name} ({participant.gender === 'M' ? 'Men' : 'Women'})
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                  Bib Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={bibNumber}
                    onChange={(e) => setBibNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. NITC-101 or 105"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-nitc-500"
                    autoFocus
                  />
                  <Hash className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Must be unique across the entire All India Inter NIT Athletics Meet.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !bibNumber}
                  className="px-5 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                >
                  {loading ? 'Saving...' : 'Save Bib Number'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleBulkSubmit} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-lg flex gap-2">
                <Zap className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Batch Allocation:</span> Automatically assigns unique Bib Numbers to all unassigned athletes without conflicting with existing numbers.
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                  Target Institute Scope
                </label>
                <select
                  value={selectedNitId}
                  onChange={(e) => setSelectedNitId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="">All Institutes (Entire Meet)</option>
                  {nits.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.short_name} ({n.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                  Numbering Scheme
                </label>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100/70 cursor-pointer">
                    <input
                      type="radio"
                      name="strategy"
                      value="institute_prefix"
                      checked={strategy === 'institute_prefix'}
                      onChange={() => setStrategy('institute_prefix')}
                    />
                    <div className="text-xs">
                      <span className="font-bold text-slate-900">Institute Code Prefix</span>
                      <p className="text-slate-500">e.g. NITC-001, NITC-002, NITT-001...</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100/70 cursor-pointer">
                    <input
                      type="radio"
                      name="strategy"
                      value="sequential"
                      checked={strategy === 'sequential'}
                      onChange={() => setStrategy('sequential')}
                    />
                    <div className="text-xs">
                      <span className="font-bold text-slate-900">Sequential Numbers</span>
                      <p className="text-slate-500">e.g. 101, 102, 103...</p>
                    </div>
                  </label>
                </div>
              </div>

              {strategy === 'sequential' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Optional Prefix</label>
                    <input
                      type="text"
                      value={prefix}
                      onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                      placeholder="e.g. ATH-"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Starting Number</label>
                    <input
                      type="number"
                      value={startNumber}
                      onChange={(e) => setStartNumber(e.target.value)}
                      min="1"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-nitc-600 hover:bg-nitc-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  {loading ? 'Allocating...' : 'Run Auto-Allocation'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
