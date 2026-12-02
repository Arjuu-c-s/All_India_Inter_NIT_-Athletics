import React from 'react';
import { Trophy, Shield, ShieldCheck, User, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import CountdownIST from './CountdownIST';

export default function Navbar({ settings }) {
  const { user, logout, isAdmin, isSubAdmin, isOperationalAdmin } = useAuth();

  const meetYear = settings?.meetYear ? ` (${settings.meetYear})` : '';

  return (
    <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-50 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center shadow-inner">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-white">
                  ALL INDIA INTER NIT ATHLETICS MEET{meetYear}
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  NIT CALICUT
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Official Registration & Meet Management System • Sports Council
              </p>
            </div>
          </div>

          {/* Right Navigation & Countdown */}
          <div className="flex items-center gap-3">
            {settings && (
              <div className="hidden lg:block">
                <CountdownIST
                  deadlineIso={settings.registrationDeadline}
                  isOpen={settings.isRegistrationOpen}
                />
              </div>
            )}

            {user && (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
                <div className="text-right hidden md:block">
                  <div className="text-xs font-bold text-slate-200">
                    {isAdmin
                      ? 'Meet Administrator'
                      : isSubAdmin
                      ? user.contactPerson || 'Sub-Administrator'
                      : user.nitShortName || user.username}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {isAdmin
                      ? `User ID: ${user.username}`
                      : isSubAdmin
                      ? `Sub-admin • ${user.username}`
                      : `User ID: ${user.username}`}
                  </div>
                </div>

                <div
                  className={`p-2 rounded-lg border flex items-center justify-center ${
                    isAdmin
                      ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                      : isSubAdmin
                      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                      : 'bg-nitc-500/20 text-nitc-300 border-nitc-500/30'
                  }`}
                  title={
                    isAdmin
                      ? 'Main Administrator'
                      : isSubAdmin
                      ? 'Operational Sub-admin'
                      : `NIT Member: ${user.nitName}`
                  }
                >
                  {isAdmin ? (
                    <Shield className="w-4 h-4" />
                  ) : isOperationalAdmin ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                </div>

                <button
                  type="button"
                  onClick={logout}
                  className="p-2 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-900 transition-colors"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile countdown row */}
        {settings && (
          <div className="lg:hidden py-2 border-t border-slate-800 flex justify-center">
            <CountdownIST
              deadlineIso={settings.registrationDeadline}
              isOpen={settings.isRegistrationOpen}
            />
          </div>
        )}
      </div>
    </header>
  );
}
