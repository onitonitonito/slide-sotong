// Fetch-based client for the API route handlers. Same call shape the UI used
// with the Muse space action RPC, so components/App.tsx barely changed.

export interface SessionInfo {
  id: number;
  title: string;
  prompt: string | null;
  isOpen: boolean;
  spotlightQuestionId: number | null;
  createdAt: string;
}

export interface QuestionInfo {
  id: number;
  sessionId: number;
  nickname: string;
  emoji: string;
  kind: "question" | "opinion";
  body: string;
  status: "open" | "answered" | "hidden";
  likeCount: number;
  likedByMe: boolean;
  createdAt: string;
}

export interface State {
  isOwner: boolean;
  canModerate: boolean;
  canCreateSession: boolean;
  sessions: SessionInfo[];
  activeSessionId: number | null;
  questions: QuestionInfo[];
  shareUrl: string | null;
}

async function call<T>(path: string, args: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(args ?? {}),
  });
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok) {
    throw new Error(data?.error ?? "잠시 후 다시 시도해 주세요.");
  }
  return data as T;
}

export const api = {
  getState: (args: {
    sessionId: number | null;
    voterKey: string;
    presenterToken: string | null;
  }) => call<State>("/api/state", args),

  createSession: (args: { title: string; prompt: string }) =>
    call<{ id: number; presenterToken: string }>("/api/sessions", args),

  setSessionOpen: (args: {
    sessionId: number;
    open: boolean;
    presenterToken: string | null;
  }) => call<{ ok: boolean }>("/api/session-open", args),

  postQuestion: (args: {
    sessionId: number;
    nickname: string;
    emoji: string;
    kind: "question" | "opinion";
    body: string;
  }) => call<{ id: number }>("/api/questions", args),

  toggleLike: (args: { questionId: number; voterKey: string }) =>
    call<{ liked: boolean }>("/api/likes", args),

  setQuestionStatus: (args: {
    questionId: number;
    status: "open" | "answered" | "hidden";
    presenterToken: string | null;
  }) => call<{ ok: boolean }>("/api/question-status", args),

  setSpotlight: (args: {
    sessionId: number;
    questionId: number | null;
    presenterToken: string | null;
  }) => call<{ ok: boolean }>("/api/spotlight", args),

  setShareUrl: (args: {
    sessionId: number | null;
    url: string | null;
    presenterToken: string | null;
  }) => call<{ ok: boolean; shareUrl: string | null }>("/api/share-url", args),
};
