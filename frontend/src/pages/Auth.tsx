import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Logo } from "../components/Layout";
import { ErrorText } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const register = mode === "register";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      await signIn(mode, Object.fromEntries(new FormData(e.currentTarget)));
      if (params.get("demo")) {
        const { recording_id } = await api<{ recording_id: string }>("/api/demo", "POST");
        navigate(`/app/recordings/${recording_id}`);
      } else navigate("/app");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid min-h-screen place-items-center p-4">
      <form onSubmit={submit} className="glass w-full max-w-sm space-y-3 p-6">
        <Logo />
        <h1 className="text-xl font-semibold">{register ? "Create your account" : "Welcome back"}</h1>
        {register && <input className="field" name="name" placeholder="Name" required />}
        <input className="field" name="email" type="email" placeholder="Email" required />
        <input className="field" name="password" type="password" placeholder="Password (8+ characters)" minLength={register ? 8 : 1} required />
        <ErrorText>{error}</ErrorText>
        <button className="btn w-full" disabled={busy}>{register ? "Register" : "Log in"}</button>
        <p className="text-sm text-slate-400">
          <Link className="text-blue-300" to={register ? "/login" : "/register"}>{register ? "I already have an account" : "Create an account"}</Link>
        </p>
      </form>
    </div>
  );
}
