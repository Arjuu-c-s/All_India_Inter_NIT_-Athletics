import React from 'react';
import { Trophy, Shield, ShieldCheck, User, LogOut, Home, Users, Settings, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import CountdownIST from './CountdownIST';

export default function Navbar({ settings, activeSection = 'home', onNavigate }) {
  const { user, logout, isAdmin, isSubAdmin, isOperationalAdmin } = useAuth();

  const navItems = isAdmin
    ? [
        { id: 'home', label: 'Portal Home', icon: Home },
        { id: 'accounts', label: 'User Accounts', icon: Users },
        { id: 'settings', label: 'Meet Settings & Credentials', icon: Settings },
        { id: 'athletics', label: 'Athletics', icon: Trophy },
        { id: 'yoga', label: 'Yoga', icon: Sparkles }
      ]
    : isSubAdmin
    ? [
        { id: 'home', label: 'Portal Home', icon: Home },
        { id: 'settings', label: 'Meet Settings', icon: Settings },
        { id: 'athletics', label: 'Athletics', icon: Trophy },
        { id: 'yoga', label: 'Yoga', icon: Sparkles }
      ]
    : [
        { id: 'home', label: 'Portal Home', icon: Home },
        { id: 'athletics', label: 'Athletics', icon: Trophy },
        { id: 'yoga', label: 'Yoga', icon: Sparkles }
      ];

  return (
    <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-50 shadow-md no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onNavigate && onNavigate('home')}
            className="flex items-center gap-3 text-left group"
          >
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-white">
                  ALL INDIA INTER NIT CALICUT 26-27
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 hidden sm:inline-block">
                  NIT CALICUT
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Official Multi-Sport Meet Portal • Sports Council
              </p>
            </div>
          </button>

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
                  <div className="text-[11px] text-slate-400">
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

        {/* Section Switcher Bar */}
        {user && (
          <div className="flex items-center gap-1.5 py-2 border-t border-slate-800/80 overflow-x-auto text-xs font-semibold">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate && onNavigate(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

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
