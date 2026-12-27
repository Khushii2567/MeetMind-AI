export interface User { user_id: string; name: string; email: string }
export interface Recording {
  recording_id: string; title: string; recording_type: "meeting" | "video"; source_platform: string;
  source_url?: string; duration: number; status: string; warning: string; created_at: string;
}
export interface Segment { segment_id: string; start: number; end: number; text: string; speaker_id: string | null; confidence: number | null }
export interface Task {
  task_id: string; recording_id: string; description: string; assigned_to: string; deadline: string;
  priority: "Low" | "Medium" | "High"; status: "Pending" | "Completed"; timestamp: number; related_discussion: string;
}
export interface Summary {
  executive_summary: string; detailed_summary: string; key_points: string[]; decisions: string[]; problems: string[];
  solutions: string[]; unresolved_questions: string[]; deadlines: string[]; takeaways: string[];
  chapters: { title: string; start: string; summary: string }[];
}
export interface Study {
  notes?: { heading: string; points: string[] }[];
  concepts?: { term: string; definition: string; explanation: string }[];
  formulas?: string[]; terminology?: string[];
  questions?: { question: string; answer: string }[];
  mcqs?: { question: string; options: string[]; answer_index: number; explanation: string }[];
  flashcards?: { front: string; back: string }[];
}
export interface Job { status: "queued" | "running" | "done" | "failed"; progress: number; error: string }
export interface Results {
  recording: Recording; segments: Segment[]; speaker_names: Record<string, string>; summary: Summary | null;
  study: Study | null; tasks: Task[]; jobs: Record<string, Job>; chunks: { total: number; done: number };
}
export interface Reference { start: number; end: number; text: string }
export interface Message { role: "user" | "assistant"; content: string; references?: Reference[] }
