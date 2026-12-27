import { motion } from "framer-motion";
import { CheckSquare, FileText, MessageSquare, Mic, ShieldCheck, TvMinimalPlay } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Logo } from "../components/Layout";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

const FEATURES = [
  [Mic, "Meeting assistant", "Capture browser meetings with permission and get a timestamped transcript."],
  [TvMinimalPlay, "YouTube learning", "Turn lectures into notes, concepts, quizzes and flashcards."],
  [CheckSquare, "Action items", "Tasks, owners and deadlines, only when they were actually said."],
  [MessageSquare, "Chat with it", "Ask questions and see the timestamps behind each answer."],
  [FileText, "Structured summaries", "Decisions, problems, open questions and takeaways."],
  [ShieldCheck, "Privacy first", "Visible recording status, explicit consent and one-click deletion."],
] as const;

export default function Landing() {
  const { user } = useAuth();
  const navigate = useNavigate();
  async function demo() {
    if (!user) return navigate("/register?demo=1");
    const { recording_id } = await api<{ recording_id: string }>("/api/demo", "POST");
    navigate(`/app/recordings/${recording_id}`);
  }
  return (
    <div className="mx-auto max-w-6xl px-5">
      <nav className="flex items-center justify-between py-5">
        <Logo />
        <div className="flex items-center gap-4 text-sm">
          <a href="#features" className="hidden sm:block">Features</a>
          <a href="#how" className="hidden sm:block">How it works</a>
          <Link to={user ? "/app" : "/login"} className="btn-ghost">{user ? "Dashboard" : "Log in"}</Link>
        </div>
      </nav>
      <header className="py-16 text-center">
        <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-3xl bg-gradient-to-r from-white via-violet-300 to-blue-400 bg-clip-text text-4xl font-extrabold text-transparent sm:text-6xl">
          Your Meetings and Videos, Intelligently Summarized.
        </motion.h1>
        <p className="mx-auto mt-5 max-w-xl text-slate-300">MeetMind AI listens with your permission, transcribes, and turns long conversations and lectures into notes and tasks.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to={user ? "/app" : "/register"} className="btn">Get Started</Link>
          <button onClick={demo} className="btn-ghost">Watch Demo</button>
        </div>
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1, y: [0, -8, 0] }} transition={{ y: { repeat: Infinity, duration: 6 } }} className="glass mx-auto mt-12 max-w-3xl p-5 text-left">
          <p className="mb-3 text-xs text-slate-400">Product preview (sample content)</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 text-sm">
              <p><span className="text-blue-300">00:23</span> I will prepare the presentation by Friday.</p>
              <p><span className="text-blue-300">00:39</span> We decided to show YouTube first.</p>
              <div className="flex h-12 items-end gap-1">
                {Array.from({ length: 30 }, (_, i) => <motion.span key={i} className="w-1.5 rounded bg-violet-400" animate={{ height: [8, 12 + ((i * 17) % 34), 8] }} transition={{ repeat: Infinity, duration: 1.4, delay: i * 0.04 }} />)}
              </div>
            </div>
            <div className="rounded-xl bg-white/5 p-3 text-sm"><p className="font-semibold">Action item</p><p>Prepare the presentation</p><p className="text-slate-400">Due Friday · Pending</p></div>
          </div>
        </motion.div>
      </header>
      <section id="features" className="grid gap-4 py-12 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(([Icon, title, text]) => (
          <motion.div key={title} whileInView={{ opacity: 1, y: 0 }} initial={{ opacity: 0, y: 20 }} viewport={{ once: true }} className="glass p-5">
            <Icon className="mb-3 text-blue-400" /><h3 className="font-semibold">{title}</h3><p className="text-sm text-slate-400">{text}</p>
          </motion.div>
        ))}
      </section>
      <section id="how" className="py-12">
        <h2 className="mb-6 text-2xl font-bold">How it works</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {["Start listening from the extension or dashboard.", "Audio is transcribed in short parts while you watch.", "Get a summary, tasks, study material and chat."].map((t, i) => <li key={t} className="glass p-5"><span className="text-3xl font-bold text-violet-400">{i + 1}</span><p className="mt-2 text-sm">{t}</p></li>)}
        </ol>
      </section>
      <section className="py-12">
        <h2 className="mb-4 text-2xl font-bold">Benefits</h2>
        <ul className="grid list-disc gap-2 pl-5 text-slate-300 sm:grid-cols-2">
          <li>Listen instead of typing notes</li><li>Find any moment by asking</li><li>Revise long lectures quickly</li><li>Keep track of who agreed to what</li>
        </ul>
      </section>
      <footer className="border-t border-white/10 py-6 text-sm text-slate-500">MeetMind AI · Always tell people before you record them.</footer>
    </div>
  );
}
