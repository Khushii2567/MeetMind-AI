import { Brain, CheckSquare, FileText, LayoutDashboard, ListVideo, LogOut, Menu, MessageSquare, Mic, Settings, TvMinimalPlay } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, NavLink, Outlet } from "react-router-dom";
import { fmt } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useRecorder } from "../lib/recorder";
import { Spinner } from "./ui";

const LINKS = [
  ["", "Overview", LayoutDashboard], ["live", "Live Meeting", Mic], ["youtube", "YouTube Assistant", TvMinimalPlay],
  ["recordings", "My Recordings", ListVideo], ["notes", "My Notes", FileText], ["tasks", "Action Items", CheckSquare],
  ["chat", "AI Chat", MessageSquare], ["settings", "Settings", Settings],
] as const;

export const Logo = () => (
  <Link to="/" className="flex items-center gap-2 text-lg font-bold"><Brain className="size-6 text-violet-400" />MeetMind AI</Link>
);

export default function Layout() {
  const { user, loading, signOut } = useAuth();
  const { recordingId, seconds, stop } = useRecorder();
  const [open, setOpen] = useState(false);
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="md:flex">
      <header className="flex justify-between p-4 md:hidden">
        <Logo />
        <button aria-label="Menu" onClick={() => setOpen(!open)}><Menu /></button>
      </header>
      <aside className={`${open ? "block" : "hidden"} m-3 glass p-4 md:sticky md:top-3 md:flex md:h-[calc(100vh-1.5rem)] md:w-60 md:flex-col`}>
        <div className="mb-6 hidden md:block"><Logo /></div>
        <nav className="space-y-1">
          {LINKS.map(([path, label, Icon]) => (
            <NavLink key={path} end={!path} to={`/app/${path}`} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${isActive ? "bg-violet-600/40" : "text-slate-300 hover:bg-white/5"}`}>
              <Icon className="size-4" />{label}
            </NavLink>
          ))}
        </nav>
        <button className="btn-ghost mt-6 md:mt-auto" onClick={signOut}><LogOut className="size-4" />Log out</button>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        {recordingId && (
          <div role="status" className="mb-4 flex items-center gap-3 rounded-xl bg-red-600/25 p-3 text-sm">
            <span className="size-2.5 animate-pulse rounded-full bg-red-500" />Recording {fmt(seconds)}
            <button className="btn-ghost ml-auto" onClick={stop}>Stop Recording</button>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
