import React, { useState } from 'react';
import { Download } from 'lucide-react';
import ParticipantAvatar from './ParticipantAvatar';

/**
 * Unified sports-themed ID Card preview matching the PDF accreditation layout:
 * Heading:
 *  - NIT CALICUT
 *  - AIINIT CALICUT 26-27
 * Supports cardType: 'athletics' | 'yoga' | 'official'
 */
export default function UnifiedIdCard({
  record,
  nit,
  cardType = 'athletics',
  sportLabel = 'Athletics',
  photoUrl,
  onDownloadPdf
}) {
  const [logoAvailable, setLogoAvailable] = useState(true);

  const isOfficial = cardType === 'official';
  const isYoga = cardType === 'yoga';
  const isManager = isOfficial && record.role === 'manager';

  const theme = isYoga
    ? {
        border: 'border-teal-800',
        primaryHex: '#115e59',
        secondaryHex: '#0d9488',
        highlightHex: '#f59e0b',
        labelBgHex: '#0f766e',
        barBgHex: '#134e4a',
        headingColor: 'text-teal-900',
        labelColor: 'text-teal-700',
        pillClass: 'bg-teal-900 text-amber-300',
        photoStripe: 'bg-teal-600',
        barLabelColor: 'text-teal-200',
        passTag: 'YOGA',
        stripeBar1: 'bg-teal-900',
        stripeBar2: 'bg-teal-500',
        stripeBar3: 'bg-amber-400',
        bottomTrim: 'border-b-4 border-b-teal-900'
      }
    : isOfficial
      ? {
          border: 'border-slate-800',
          primaryHex: '#1e293b',
          secondaryHex: isManager ? '#d97706' : '#2563eb',
          highlightHex: '#fbbf24',
          labelBgHex: isManager ? '#0f172a' : '#1e3a8a',
          barBgHex: isManager ? '#1e293b' : '#334155',
          headingColor: 'text-slate-900',
          labelColor: isManager ? 'text-amber-700' : 'text-blue-700',
          pillClass: 'bg-slate-900 text-amber-300',
          photoStripe: isManager ? 'bg-amber-500' : 'bg-blue-600',
          barLabelColor: 'text-slate-300',
          passTag: isManager ? 'MANAGER' : 'STAFF',
          stripeBar1: 'bg-slate-900',
          stripeBar2: isManager ? 'bg-amber-500' : 'bg-blue-600',
          stripeBar3: 'bg-amber-400',
          bottomTrim: 'border-b-4 border-b-slate-900'
        }
      : {
          border: 'border-[#0f273d]',
          primaryHex: '#0f273d',
          secondaryHex: '#ea580c',
          highlightHex: '#f59e0b',
          labelBgHex: '#1e3a5f',
          barBgHex: '#0f273d',
          headingColor: 'text-[#0f273d]',
          labelColor: 'text-orange-700',
          pillClass: 'bg-[#0f273d] text-amber-300',
          photoStripe: 'bg-orange-600',
          barLabelColor: 'text-sky-200',
          passTag: 'ATHLETICS',
          stripeBar1: 'bg-[#0f273d]',
          stripeBar2: 'bg-orange-600',
          stripeBar3: 'bg-amber-400',
          bottomTrim: 'border-b-4 border-b-[#0f273d]'
        };

  return (
    <div
      className={`relative rounded-xl border-2 ${theme.border} ${theme.bottomTrim} bg-white shadow-sm overflow-hidden flex flex-col justify-between print-break-inside-avoid`}
    >
      {/* Running-track concentric arc motif & speed lines in lower-right card background */}
      <svg
        aria-hidden="true"
        viewBox="0 0 300 220"
        preserveAspectRatio="none"
        className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
      >
        <g opacity="0.09" fill="none">
          <circle cx="305" cy="205" r="78" stroke={theme.secondaryHex} strokeWidth="2" />
          <circle cx="305" cy="205" r="90" stroke={theme.primaryHex} strokeWidth="2" />
          <circle cx="305" cy="205" r="102" stroke={theme.secondaryHex} strokeWidth="2" />
          <circle cx="305" cy="205" r="114" stroke={theme.primaryHex} strokeWidth="2" />
          <circle cx="305" cy="205" r="126" stroke={theme.highlightHex} strokeWidth="1.5" strokeDasharray="6 4" />
        </g>
        <g opacity="0.05" stroke={theme.primaryHex} strokeWidth="4">
          <line x1="205" y1="220" x2="300" y2="95" />
          <line x1="230" y1="220" x2="310" y2="115" />
        </g>
      </svg>

      {/* Left vertical stadium track-lane triple accent bars */}
      <div className="pointer-events-none absolute left-0 top-[58px] bottom-0 flex z-10">
        <div className={`w-1 ${theme.stripeBar1}`} />
        <div className={`w-0.5 ${theme.stripeBar2}`} />
        <div className={`w-[2px] ${theme.stripeBar3}`} />
      </div>

      {/* Subtle dimmed watermark in card body when official logo exists */}
      {logoAvailable && (
        <img
          src="/api/logo"
          alt=""
          aria-hidden="true"
          onError={() => setLogoAvailable(false)}
          className="pointer-events-none select-none absolute left-1/2 top-[60%] -translate-x-1/2 -translate-y-1/2 w-36 h-36 object-contain opacity-[0.065] mix-blend-multiply z-0"
        />
      )}

      {/* Top sports header bar with lanyard punch notch + crisp white logo strip + right racing ribbons */}
      <div className="relative z-10 bg-white border-b border-slate-300 overflow-hidden">
        {/* Top dual-tone bar with centered lanyard slot */}
        <div
          className="relative h-2 flex items-center justify-center"
          style={{ backgroundColor: theme.primaryHex }}
        >
          <span className="w-8 h-1 rounded-full bg-white/95 shadow-inner" />
        </div>
        <div className="h-[2px] w-full" style={{ backgroundColor: theme.highlightHex }} />

        {/* Right diagonal athletic racing stripes */}
        <svg
          aria-hidden="true"
          viewBox="0 0 110 64"
          preserveAspectRatio="none"
          className="pointer-events-none select-none absolute right-0 top-[10px] bottom-0 h-[calc(100%-10px)] w-24 z-0"
        >
          <polygon points="44,0 110,0 110,64 16,64" fill={theme.primaryHex} />
          <polygon points="37,0 44,0 16,64 9,64" fill={theme.secondaryHex} />
          <polygon points="32,0 37,0 9,64 4,64" fill={theme.highlightHex} />
        </svg>

        <div className="relative z-10 px-3 py-2 flex items-center gap-2.5">
          {logoAvailable && (
            <img
              src="/api/logo"
              alt="NIT Calicut Logo"
              onError={() => setLogoAvailable(false)}
              className="w-11 h-11 object-contain flex-shrink-0 mix-blend-multiply"
            />
          )}

          <div className={`flex-1 min-w-0 pr-12 ${logoAvailable ? 'text-left' : 'text-center'}`}>
            <div className={`text-[11px] font-extrabold ${theme.headingColor} tracking-wide uppercase leading-tight`}>
              NIT CALICUT
            </div>
            <div className="text-[11px] font-extrabold text-nitc-800 tracking-wide uppercase leading-tight">
              AIINIT CALICUT 26-27
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className={`inline-block px-2 py-0.5 rounded ${theme.pillClass} font-extrabold text-[9px] uppercase tracking-wider`}>
                {theme.passTag} • ID CARD
              </span>
            </div>
          </div>

          <div className="text-right flex-shrink-0 pl-1">
            <div className="text-[9px] font-extrabold uppercase tracking-wider text-white leading-tight">
              {sportLabel}
            </div>
            <div className="text-[8px] font-bold uppercase tracking-widest text-amber-300 leading-tight">
              {isOfficial ? 'Official' : 'Meet Pass'}
            </div>
          </div>
        </div>
      </div>

      {/* Card Body */}
      <div className="relative z-10 pl-4 pr-3.5 py-3.5 flex gap-3.5 items-start">
        {/* Sport-framed passport photo */}
        <div className="relative flex-shrink-0 p-0.5 bg-white border border-slate-300 rounded shadow-xs overflow-hidden">
          <div className={`h-1 w-full ${theme.photoStripe} mb-0.5 rounded-t-xs`} />
          <ParticipantAvatar
            participantId={record.id}
            photoPath={photoUrl}
            hasPhoto={record.hasPhoto}
            name={record.name}
            size="card"
            refreshKey={record.updated_at}
          />
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div>
            <div className={`text-[10px] font-extrabold uppercase tracking-wider ${theme.labelColor}`}>
              {isOfficial ? 'Official Name' : 'Candidate Name'}
            </div>
            <div className="font-extrabold text-slate-900 text-sm leading-tight break-words">
              {record.name}
            </div>
          </div>

          <div>
            <div className={`text-[10px] font-extrabold uppercase tracking-wider ${theme.labelColor}`}>
              Institute Represented
            </div>
            <div className="font-semibold text-slate-800 text-xs leading-tight">
              {nit?.name || record.nit_name || nit?.short_name || record.nit_short_name}
            </div>
          </div>

          {isOfficial ? (
            <div className="text-[11px] text-slate-700 font-medium">
              Sport: <span className="font-bold text-slate-900">{sportLabel}</span>
              {nit?.code ? <span className="text-slate-500"> &bull; {nit.code}</span> : null}
            </div>
          ) : (
            <div className="text-[11px] text-slate-700 font-medium">
              Category:{' '}
              <span className="font-bold text-slate-900">
                {record.gender === 'M' ? 'Men' : 'Women'}
              </span>
              {nit?.code ? <span className="text-slate-500"> &bull; {nit.code}</span> : null}
            </div>
          )}
        </div>
      </div>

      {/* Slanted Racing Highlight Bar & Footer */}
      <div className="relative z-10 pl-4 pr-3.5 pb-2.5 space-y-1.5">
        <div
          className="relative rounded-lg overflow-hidden flex items-center justify-between px-3 py-2 border border-slate-900/20"
          style={{ backgroundColor: theme.barBgHex }}
        >
          {/* Slanted diagonal left color block + highlight divider */}
          <svg
            aria-hidden="true"
            viewBox="0 0 260 40"
            preserveAspectRatio="none"
            className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
          >
            <polygon points="0,0 108,0 92,40 0,40" fill={theme.labelBgHex} />
            <polygon points="108,0 112,0 96,40 92,40" fill={theme.highlightHex} />
          </svg>

          <span className={`relative z-10 text-[10px] font-extrabold uppercase tracking-wider ${theme.barLabelColor}`}>
            {cardType === 'athletics' ? 'Bib Number' : isYoga ? 'Athlete ID' : 'Designation'}
          </span>

          {cardType === 'athletics' && (
            <span
              className={`relative z-10 font-mono font-extrabold text-sm ${
                record.chess_number ? 'text-amber-400' : 'text-rose-300'
              }`}
            >
              {record.chess_number || 'UNASSIGNED'}
            </span>
          )}

          {isYoga && (
            <span className="relative z-10 font-mono font-extrabold text-sm text-white">
              {record.athlete_id || '—'}
            </span>
          )}

          {isOfficial && (
            <span
              className={`relative z-10 font-extrabold text-xs tracking-wider uppercase ${
                isManager ? 'text-amber-400' : 'text-white'
              }`}
            >
              {isManager ? 'Manager' : 'Staff'}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <span className="text-[9.5px] font-semibold tracking-wide text-slate-500 uppercase">
            All India Inter NIT Meet &bull; NIT Calicut
          </span>
          {onDownloadPdf && (
            <button
              type="button"
              onClick={() => onDownloadPdf(record)}
              className="no-print px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded text-[11px] font-semibold border border-slate-300 flex items-center gap-1 transition-colors"
            >
              <Download className="w-3 h-3" />
              Card PDF
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
