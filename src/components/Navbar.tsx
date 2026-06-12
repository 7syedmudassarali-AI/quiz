import { auth } from "../lib/firebase";
import { UserProfile } from "../types";
import { LogOut, GraduationCap, UserCircle } from "lucide-react";

interface Props {
  user: UserProfile;
}

export default function Navbar({ user }: Props) {
  return (
    <nav className="h-20 border-b border-slate-800 bg-slate-900/40 backdrop-blur-2xl flex items-center justify-between px-10 sticky top-0 z-40">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 bg-[#0a182d] rounded-xl flex items-center justify-center font-bold text-amber-400 shadow-lg border border-amber-500/40">
          <GraduationCap className="w-5 h-5 text-amber-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 uppercase leading-none">
            UET <span className="text-amber-400">Portal</span>
          </h1>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.3em] mt-1 leading-none">Management Core</p>
        </div>
      </div>

      <div className="flex items-center gap-8">
        <div className="hidden lg:flex items-center gap-3 px-4 py-1.5 bg-slate-950/50 rounded-full border border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-widest shadow-inner">
          <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]"></div>
          {user.role === 'admin' ? 'Strategic Registry' : 'Edge Connectivity Operational'}
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-slate-100 uppercase tracking-tight">{user.displayName}</p>
            <p className="text-[10px] text-indigo-400 font-mono lowercase tracking-normal leading-none mt-1">
              {user.email}
            </p>
          </div>
          <div className="relative group">
            <div className="absolute inset-0 bg-indigo-600 rounded-2xl blur-lg opacity-0 group-hover:opacity-20 transition-opacity"></div>
            {user.photoURL ? (
              <img src={user.photoURL} alt={user.displayName} className="w-10 h-10 rounded-2xl border-2 border-slate-800 hover:border-indigo-500 transition-all relative z-10 object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-slate-800 flex items-center justify-center text-xs text-slate-400 border-2 border-slate-800 hover:border-indigo-500 transition-all relative z-10 font-bold">
                {user.displayName?.substring(0, 2).toUpperCase() || <UserCircle className="w-6 h-6" />}
              </div>
            )}
          </div>
        </div>
        
        <div className="h-10 w-px bg-slate-800"></div>

        <button
          onClick={() => auth.signOut()}
          className="p-3 bg-slate-800 hover:bg-red-500/10 text-slate-400 hover:text-red-400 rounded-2xl border border-slate-700 hover:border-red-500/30 transition-all shadow-lg"
          title="De-authorise Session"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>
    </nav>
  );
}
