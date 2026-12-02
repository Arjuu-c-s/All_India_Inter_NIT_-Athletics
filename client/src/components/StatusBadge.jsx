import React from 'react';
import { CheckCircle2, Clock, Lock, AlertCircle, Shield, User, Award, ShieldCheck } from 'lucide-react';

export default function StatusBadge({ type, value, label }) {
  if (type === 'submission') {
    const val = (value || 'draft').toLowerCase();
    if (val === 'submitted') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          {label || 'Submitted'}
        </span>
      );
    }
    if (val === 'locked') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300">
          <Lock className="w-3 h-3 text-rose-600" />
          {label || 'Locked'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
        <Clock className="w-3 h-3 text-amber-600" />
        {label || 'Draft Mode'}
      </span>
    );
  }

  if (type === 'account') {
    const isActive = value === 'active' || value === 1 || value === true;
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
          isActive
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            : 'bg-rose-50 text-rose-700 border border-rose-200'
        }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
        {isActive ? 'Active' : 'Inactive'}
      </span>
    );
  }

  if (type === 'role') {
    if (value === 'admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
          <Shield className="w-3 h-3 text-amber-700" />
          Admin
        </span>
      );
    }
    if (value === 'sub_admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">
          <ShieldCheck className="w-3 h-3 text-indigo-700" />
          Sub-admin
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
        <User className="w-3 h-3 text-blue-600" />
        Member
      </span>
    );
  }

  if (type === 'bib' || type === 'chess') {
    const hasBib = Boolean(value);
    if (hasBib) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md font-mono text-xs font-bold bg-slate-900 text-white shadow-sm border border-slate-700">
          <Award className="w-3 h-3 text-amber-400" />
          {value}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
        <AlertCircle className="w-3 h-3 text-amber-600" />
        Unassigned
      </span>
    );
  }

  if (type === 'gender') {
    return value === 'M' ? (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
        Men
      </span>
    ) : (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-pink-100 text-pink-800 border border-pink-200">
        Women
      </span>
    );
  }

  if (type === 'event_type') {
    return value === 'relay' ? (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
        Relay
      </span>
    ) : (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
        Individual
      </span>
    );
  }

  return <span>{value}</span>;
}
