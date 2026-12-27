import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

export function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`glass p-5 ${className}`}>
      {title && <h3 className="mb-3 font-semibold text-violet-200">{title}</h3>}
      {children}
    </motion.section>
  );
}

export const Spinner = ({ label = "Loading" }: { label?: string }) => (
  <div role="status" className="flex items-center gap-2 py-6 text-slate-400"><Loader2 className="size-4 animate-spin" />{label}</div>
);

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-4 text-sm text-slate-400">{children}</p>;

export const ErrorText = ({ children }: { children?: string }) =>
  children ? <p role="alert" className="my-2 text-sm text-amber-300">{children}</p> : null;

export const Title = ({ children, sub }: { children: ReactNode; sub?: string }) => (
  <div className="mb-6"><h1 className="text-2xl font-bold">{children}</h1>{sub && <p className="text-sm text-slate-400">{sub}</p>}</div>
);
