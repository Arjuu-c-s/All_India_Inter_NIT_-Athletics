import React from 'react';
import {
  Trophy, Sparkles, Users, Settings, ArrowRight, ShieldCheck, UserCheck, Calendar, MapPin
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LandingPage({ settings, onSelectSection }) {
  const { user, isAdmin, isSubAdmin, isMember } = useAuth();

  const deadlineText = settings?.registrationDeadline
    ? new Date(settings.registrationDeadline).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short'
      }) + ' IST'
    : 'Not Set';

  const cards = isMember
    ? [
        {
          id: 'athletics',
          title: 'Athletics',
          subtitle: 'Track, Field & Relays Delegation',
          description:
            'Register Athletics candidates, upload passport photos, manage event entries, add your Athletics Manager & Staff, and download PDF/Excel rosters.',
          icon: Trophy,
          accent: 'from-amber-500 to-amber-600',
          border: 'border-amber-200 hover:border-amber-400',
          badge: 'Sport Portal'
        },
        {
          id: 'yoga',
          title: 'Yoga',
          subtitle: 'Men & Women Yoga Delegation',
          description:
            'Register Yoga participants (Name, Photo, Men/Women Category, DOB, Institute ID / Roll No), track separate Men & Women quotas, add your Yoga Manager & Staff, and export PDF/Excel.',
          icon: Sparkles,
          accent: 'from-teal-600 to-emerald-600',
          border: 'border-teal-200 hover:border-teal-400',
          badge: 'Sport Portal'
        }
      ]
    : [
        ...(isAdmin
          ? [
              {
                id: 'accounts',
                title: 'User Accounts',
                subtitle: 'Members, Sub-admins & Security',
                description:
                  'Create NIT Member or Sub-admin accounts, search and edit user details, retrieve encrypted Member passwords with re-authentication, and review security audit logs.',
                icon: Users,
                accent: 'from-blue-600 to-indigo-700',
                border: 'border-blue-200 hover:border-blue-400',
                badge: 'Main Admin Only'
              }
            ]
          : []),
        {
          id: 'settings',
          title: isAdmin ? 'Meet Settings & Credentials' : 'Meet Settings',
          subtitle: isAdmin
            ? 'Global Meet Info, Admin Login & System Reset'
            : 'Global Meet Dates, Venue & Registration Deadline',
          description: isAdmin
            ? 'Configure meet dates, venue, and shared IST registration deadline, update Main Admin User ID & Password, or wipe demo data.'
            : 'View and update general meet details, venue information, and the shared registration window.',
          icon: Settings,
          accent: 'from-slate-700 to-slate-900',
          border: 'border-slate-300 hover:border-slate-500',
          badge: isAdmin ? 'Main Admin Control' : 'Operational Settings'
        },
        {
          id: 'athletics',
          title: 'Athletics',
          subtitle: 'Events, Bib Numbers, Quotas, Officials & ID Cards',
          description:
            'Manage Athletics limits (Max per NIT, Max Non-Relay, 6-member Relay Teams), events, participant records, Bib Numbers, Managers & Staff, ID Cards, and PDF/Excel reports.',
          icon: Trophy,
          accent: 'from-amber-500 to-amber-600',
          border: 'border-amber-200 hover:border-amber-400',
          badge: 'Operational Sport Area'
        },
        {
          id: 'yoga',
          title: 'Yoga',
          subtitle: 'Men/Women Quotas, Participants, Officials & ID Cards',
          description:
            'Set separate Men and Women per-NIT Yoga quotas, inspect registered participants, manage Yoga Managers & Staff, download PDF/Excel lists, and generate Yoga & Official ID cards.',
          icon: Sparkles,
          accent: 'from-teal-600 to-emerald-600',
          border: 'border-teal-200 hover:border-teal-400',
          badge: 'Operational Sport Area'
        }
      ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Welcome Banner */}
      <div className="bg-slate-900 rounded-2xl p-6 sm:p-8 text-white shadow-xl border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
            {isAdmin ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" /> MAIN ADMINISTRATOR PORTAL
              </>
            ) : isSubAdmin ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" /> SUB-ADMINISTRATOR PORTAL
              </>
            ) : (
              <>
                <UserCheck className="w-3.5 h-3.5" /> {user?.nitShortName || user?.nitName || 'NIT MEMBER'} PORTAL
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            All India Inter NIT Athletics & Yoga 2026-27
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl">
            {isMember
              ? `Signed in as ${user?.nitName || user?.username}. Select a sport below to manage participants, team managers & staff, and official exports for your institute.`
              : isAdmin
              ? 'Full administrative access across User Accounts, Meet Settings & Credentials, Athletics, and Yoga.'
              : 'Operational administrative access across Meet Settings, Athletics, and Yoga.'}
          </p>
        </div>

        <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-4 space-y-2 text-xs min-w-[260px]">
          <div className="flex items-center gap-2 text-slate-300">
            <MapPin className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>{settings?.hostInstitute || 'National Institute of Technology Calicut'}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <Calendar className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>Deadline: <strong className="text-white">{deadlineText}</strong></span>
          </div>
        </div>
      </div>

      {/* Section Choice Cards */}
      <div>
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-4">
          Select an Area to Open
        </h2>

        <div className={`grid grid-cols-1 ${cards.length === 2 ? 'md:grid-cols-2' : cards.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-6`}>
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectSection(card.id)}
                className={`group text-left bg-white rounded-2xl border-2 ${card.border} p-6 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between gap-5`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${card.accent} text-white flex items-center justify-center shadow-md`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {card.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl font-extrabold text-slate-900 group-hover:text-nitc-700 transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mt-0.5">
                      {card.subtitle}
                    </p>
                    <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-bold text-nitc-700">
                  <span>Open {card.title}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
