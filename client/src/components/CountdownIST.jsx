import React, { useState, useEffect } from 'react';
import { Clock, AlertTriangle, CheckCircle, Lock } from 'lucide-react';

export default function CountdownIST({ deadlineIso, isOpen = true }) {
  const [timeLeft, setTimeLeft] = useState(calculateTimeLeft());

  function calculateTimeLeft() {
    if (!deadlineIso) return { expired: false, days: 0, hours: 0, minutes: 0, seconds: 0 };
    const difference = new Date(deadlineIso).getTime() - new Date().getTime();
    if (difference <= 0) {
      return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
    }
    return {
      expired: false,
      days: Math.floor(difference / (1000 * 60 * 60 * 24)),
      hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
      minutes: Math.floor((difference / 1000 / 60) % 60),
      seconds: Math.floor((difference / 1000) % 60)
    };
  }

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft());
    }, 1000);
    return () => clearInterval(timer);
  }, [deadlineIso]);

  // Format deadline string in IST
  const formattedIstDate = deadlineIso
    ? new Date(deadlineIso).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }) + ' IST'
    : 'Not Set';

  if (!isOpen) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
        <Lock className="w-4 h-4 text-rose-600 flex-shrink-0" />
        <div>
          <span className="font-semibold">Registration Closed</span> (Manually locked by Meet Admin)
        </div>
      </div>
    );
  }

  if (timeLeft.expired) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
        <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
        <div>
          <span className="font-semibold">Deadline Passed</span>: {formattedIstDate}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white shadow-sm border border-slate-800">
      <div className="flex items-center gap-1.5 text-xs text-slate-300">
        <Clock className="w-3.5 h-3.5 text-amber-400" />
        <span className="text-slate-400">Deadline:</span>
        <span className="font-medium text-slate-200">{formattedIstDate}</span>
      </div>

      <div className="flex items-center gap-1 text-xs font-mono font-bold tracking-tight">
        <span className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-amber-300">
          {timeLeft.days}d
        </span>
        <span className="text-slate-500">:</span>
        <span className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-amber-300">
          {String(timeLeft.hours).padStart(2, '0')}h
        </span>
        <span className="text-slate-500">:</span>
        <span className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-amber-300">
          {String(timeLeft.minutes).padStart(2, '0')}m
        </span>
        <span className="text-slate-500">:</span>
        <span className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-amber-300">
          {String(timeLeft.seconds).padStart(2, '0')}s
        </span>
      </div>
    </div>
  );
}
