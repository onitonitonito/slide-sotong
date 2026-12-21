import { useEffect, useMemo, useState, type FormEvent } from "react";
import QRCode from "react-qr-code";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Question = State["questions"][number];
type Kind = "question" | "opinion";
type Sort = "likes" | "new";

// Playful auto-nicknames: an adjective plus a character, with its emoji.
const CHARACTERS: { emoji: string; name: string }[] = [
  { emoji: "🦊", name: "여우" },
  { emoji: "🐼", name: "판다" },
  { emoji: "🦉", name: "부엉이" },
  { emoji: "🐙", name: "문어" },
  { emoji: "🦄", name: "유니콘" },
  { emoji: "🐸", name: "개구리" },
  { emoji: "🦩", name: "플라밍고" },
  { emoji: "🐳", name: "고래" },
  { emoji: "🦔", name: "고슴도치" },
  { emoji: "🐢", name: "거북이" },
  { emoji: "🦜", name: "앵무새" },
  { emoji: "🐨", name: "코알라" },
  { emoji: "🦦", name: "수달" },
  { emoji: "🐧", name: "펭귄" },
  { emoji: "🦁", name: "사자" },
  { emoji: "🐰", name: "토끼" },
  { emoji: "🦋", name: "나비" },
  { emoji: "🐝", name: "꿀벌" },
  { emoji: "🦖", name: "공룡" },
  { emoji: "🚀", name: "로켓" },
];
const ADJECTIVES = [
  "호기심많은",
  "졸린",
  "신난",
  "엉뚱한",
  "반짝이는",
  "용감한",
  "느긋한",
  "재빠른",
  "몽글몽글",
  "씩씩한",
  "궁금한",
  "느릿느릿",
  "통통튀는",
  "차분한",
  "깜짝놀란",
];

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)] ?? list[0]!;
}

function randomIdentity() {
  const character = pick(CHARACTERS);
  return { emoji: character.emoji, nickname: `${pick(ADJECTIVES)}${character.name}` };
}

function loadLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function saveLocal(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode etc.: identity just won't persist.
  }
}

function initialIdentity() {
  const nickname = loadLocal("qa-nickname");
  const emoji = loadLocal("qa-emoji");
  if (nickname && emoji) return { nickname, emoji };
  const fresh = randomIdentity();
  saveLocal("qa-nickname", fresh.nickname);
  saveLocal("qa-emoji", fresh.emoji);
  return fresh;
}

function initialVoterKey() {
  const existing = loadLocal("qa-voter-key");
  if (existing) return existing;
  const fresh =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `v-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  saveLocal("qa-voter-key", fresh);
  return fresh;
}

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function App() {
  const queryClient = useQueryClient();
  const [voterKey] = useState(initialVoterKey);
  const [identity, setIdentity] = useState(initialIdentity);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [kind, setKind] = useState<Kind>("question");
  const [body, setBody] = useState("");
  const [sort, setSort] = useState<Sort>("likes");
  const [notice, setNotice] = useState("");
  const [showNewSession, setShowNewSession] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [presenterToken, setPresenterToken] = useState<string | null>(
    () => loadLocal("qa-presenter-token") || null,
  );
  const [showPresenterForm, setShowPresenterForm] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  // Invite panel: open by default for the presenter, collapsed for audience.
  const [showInvite, setShowInvite] = useState<boolean | null>(null);
  const [showQrBig, setShowQrBig] = useState(false);

  const state = useQuery({
    queryKey: ["qa-state", selectedSessionId, voterKey, presenterToken],
    queryFn: () =>
      api.getState({ sessionId: selectedSessionId, voterKey, presenterToken }),
    refetchInterval: 3000,
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["qa-state"] });
  const onError = (error: unknown) =>
    setNotice(error instanceof Error ? error.message : "잠시 후 다시 시도해 주세요.");

  const createSession = useMutation({
    mutationFn: () => api.createSession({ title: newTitle, prompt: newPrompt }),
    onSuccess: ({ id, presenterToken: issued }) => {
      setPresenterToken(issued);
      saveLocal("qa-presenter-token", issued);
      setSelectedSessionId(id);
      setNewTitle("");
      setNewPrompt("");
      setShowNewSession(false);
      setNotice(
        `새 세션을 열었어요! 발표자 토큰은 ${issued} 입니다. 발표용 노트북 등 다른 기기에서 발표자 모드를 열 때 필요하니 복사해 두세요.`,
      );
    },
    onError,
    onSettled: invalidate,
  });
  const unlockPresenter = useMutation({
    mutationFn: (token: string) =>
      api.getState({ sessionId: selectedSessionId, voterKey, presenterToken: token }),
    onSuccess: (result, token) => {
      if (result.canModerate) {
        setPresenterToken(token);
        saveLocal("qa-presenter-token", token);
        setShowPresenterForm(false);
        setTokenInput("");
        setNotice("발표자 모드가 열렸어요. 질문을 크게 띄우고 답변 완료·숨기기를 할 수 있어요.");
      } else {
        setNotice("발표자 토큰이 맞지 않아요. 다시 확인해 주세요.");
      }
    },
    onError,
    onSettled: invalidate,
  });
  const setSessionOpen = useMutation({
    mutationFn: (args: { sessionId: number; open: boolean }) =>
      api.setSessionOpen({ ...args, presenterToken }),
    onError,
    onSettled: invalidate,
  });
  const post = useMutation({
    mutationFn: (sessionId: number) =>
      api.postQuestion({
        sessionId,
        nickname: identity.nickname,
        emoji: identity.emoji,
        kind,
        body,
      }),
    onSuccess: () => {
      setBody("");
      setNotice(kind === "question" ? "질문이 올라갔어요!" : "의견이 올라갔어요!");
    },
    onError,
    onSettled: invalidate,
  });
  const toggleLike = useMutation({
    mutationFn: (questionId: number) => api.toggleLike({ questionId, voterKey }),
    onError,
    onSettled: invalidate,
  });
  const setStatus = useMutation({
    mutationFn: (args: { questionId: number; status: Question["status"] }) =>
      api.setQuestionStatus({ ...args, presenterToken }),
    onError,
    onSettled: invalidate,
  });
  const setSpotlight = useMutation({
    mutationFn: (args: { sessionId: number; questionId: number | null }) =>
      api.setSpotlight({ ...args, presenterToken }),
    onError,
    onSettled: invalidate,
  });
  const setShareUrl = useMutation({
    mutationFn: (args: { sessionId: number | null; url: string | null }) =>
      api.setShareUrl({ ...args, presenterToken }),
    onSuccess: ({ shareUrl }) =>
      setNotice(
        shareUrl
          ? "초대 링크를 저장했어요. QR을 크게 띄워 청중이 스캔하게 하세요."
          : "초대 링크를 지웠어요.",
      ),
    onError,
    onSettled: invalidate,
  });

  useEffect(() => {
    if (!showQrBig) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowQrBig(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showQrBig]);

  const data = state.data;
  const activeSession =
    data?.sessions.find((s) => s.id === data.activeSessionId) ?? null;
  const questions = useMemo(() => {
    const list = [...(data?.questions ?? [])];
    const rank = (q: Question) =>
      q.status === "open" ? 0 : q.status === "answered" ? 1 : 2;
    list.sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (sort === "likes" && a.likeCount !== b.likeCount)
        return b.likeCount - a.likeCount;
      return b.id - a.id;
    });
    return list;
  }, [data?.questions, sort]);
  const spotlight =
    questions.find((q) => q.id === activeSession?.spotlightQuestionId) ?? null;
  const openCount = questions.filter((q) => q.status === "open").length;
  const inviteOpen = showInvite ?? (data?.canModerate ?? false);

  const applyIdentity = (next: { nickname: string; emoji: string }) => {
    setIdentity(next);
    saveLocal("qa-nickname", next.nickname);
    saveLocal("qa-emoji", next.emoji);
  };

  const submitPost = (event: FormEvent) => {
    event.preventDefault();
    if (!activeSession) return;
    if (!identity.nickname.trim()) {
      setNotice("닉네임을 입력해 주세요. 자동 닉네임을 뽑아도 좋아요.");
      return;
    }
    if (!body.trim()) {
      setNotice(kind === "question" ? "질문 내용을 입력해 주세요." : "의견 내용을 입력해 주세요.");
      return;
    }
    post.mutate(activeSession.id);
  };

  const submitSession = (event: FormEvent) => {
    event.preventDefault();
    if (!newTitle.trim()) {
      setNotice("세션 제목을 입력해 주세요. 예: 공부의 종말 — 발표 후 토론");
      return;
    }
    createSession.mutate();
  };

  const submitUnlock = (event: FormEvent) => {
    event.preventDefault();
    if (tokenInput.trim().length < 16) {
      setNotice("세션을 열 때 발급된 발표자 토큰을 붙여넣어 주세요.");
      return;
    }
    unlockPresenter.mutate(tokenInput.trim());
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-16">
        {state.isPending && (
          <p className="py-16 text-center text-[var(--dim)]">토론방을 여는 중이에요…</p>
        )}
        {state.error && (
          <div className="sticker p-5 text-center">
            <p className="font-bold">토론방을 불러오지 못했어요.</p>
            <button
              type="button"
              className="sticker-btn mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-bold text-[var(--on-accent)]"
              onClick={() => state.refetch()}
            >
              다시 시도
            </button>
          </div>
        )}

        {data && !activeSession && (
          <section className="pop-in">
            <div className="sticker p-6 text-center">
              <p className="text-5xl" aria-hidden="true">💬</p>
              <h1 className="mt-3 font-display text-3xl">발표 후 실시간 소통</h1>
              <p className="mt-2 text-[var(--dim)]">
                {data.canCreateSession
                  ? "첫 토론 세션을 열어 보세요. 세션을 열면 청중이 QR로 들어와 로그인 없이 질문과 의견을 남길 수 있어요."
                  : "발표자가 세션을 열면 이곳이 실시간 토론방으로 바뀌어요. 새로고침하지 않아도 자동으로 열리니, 그동안 닉네임부터 골라 두세요."}
              </p>
            </div>
            {!data.canCreateSession && (
              <div className="sticker mt-5 p-5">
                <p className="font-display text-lg">오늘의 내 닉네임</p>
                <div className="mt-3">
                  <NicknamePicker identity={identity} applyIdentity={applyIdentity} />
                </div>
                <p className="mt-2 text-sm text-[var(--dim)]">
                  이모지와 닉네임은 자동으로 뽑아 드렸어요. 마음에 안 들면 직접 지어도
                  좋아요. 로그인 없이 바로 참여해요.
                </p>
                <p className="mt-3 text-sm text-[var(--dim)]">
                  발표자이신가요? Muse 앱에서 이 페이지를 열면 세션을 만들 수 있어요.
                </p>
              </div>
            )}
            {data.canCreateSession && (
              <form onSubmit={submitSession} className="sticker mt-5 p-5">
                <SessionFields
                  title={newTitle}
                  prompt={newPrompt}
                  setTitle={setNewTitle}
                  setPrompt={setNewPrompt}
                />
                <button
                  type="submit"
                  disabled={createSession.isPending}
                  className="sticker-btn mt-4 w-full rounded-full bg-[var(--accent)] px-5 py-3 font-display text-lg text-[var(--on-accent)]"
                >
                  세션 열기
                </button>
              </form>
            )}
            {data.canCreateSession && (
              <InvitePanel
                key={data.shareUrl ?? "no-share-url"}
                shareUrl={data.shareUrl}
                canEdit
                saving={setShareUrl.isPending}
                onSave={(url) => setShareUrl.mutate({ sessionId: null, url })}
                onShowBig={() => setShowQrBig(true)}
                onNotice={setNotice}
              />
            )}
            {notice && (
              <p role="status" className="mt-4 text-center font-bold text-[var(--accent)]">
                {notice}
              </p>
            )}
          </section>
        )}

        {data && activeSession && (
          <>
            <header className="pop-in">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-sm font-bold">
                  <span
                    className="live-dot inline-block h-2.5 w-2.5 rounded-full bg-[var(--coral)]"
                    aria-hidden="true"
                  />
                  실시간 토론
                </span>
                <span
                  className={`rounded-full border-2 border-[var(--border)] px-3 py-1 text-sm font-bold ${
                    activeSession.isOpen
                      ? "bg-[var(--mint)] text-[#0b2e25]"
                      : "bg-[var(--sunny)] text-[#4a3200]"
                  }`}
                >
                  {activeSession.isOpen ? "질문 받는 중" : "마감됨"}
                </span>
                <span className="text-sm text-[var(--dim)]">
                  글 {questions.filter((q) => q.status !== "hidden").length}개 · 답변 대기 {openCount}개
                </span>
              </div>
              <h1 className="mt-3 font-display text-4xl leading-tight">
                {activeSession.title}
              </h1>
              {activeSession.prompt && (
                <p className="mt-1 text-lg text-[var(--dim)]">{activeSession.prompt}</p>
              )}

              {(
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {data.sessions.length > 1 && (
                    <label className="flex items-center gap-2 text-sm font-bold">
                      세션
                      <select
                        aria-label="세션 선택"
                        className="rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-bold"
                        value={activeSession.id}
                        onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                      >
                        {data.sessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                            {s.isOpen ? "" : " (마감)"}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {data.canCreateSession && (
                    <button
                      type="button"
                      className="sticker-btn rounded-full bg-[var(--surface)] px-4 py-1.5 text-sm font-bold"
                      onClick={() => setShowNewSession((v) => !v)}
                    >
                      + 새 세션
                    </button>
                  )}
                  {data.canModerate && (
                      <button
                        type="button"
                        className="sticker-btn rounded-full bg-[var(--surface)] px-4 py-1.5 text-sm font-bold"
                        disabled={setSessionOpen.isPending}
                        onClick={() =>
                          setSessionOpen.mutate({
                            sessionId: activeSession.id,
                            open: !activeSession.isOpen,
                          })
                        }
                      >
                        {activeSession.isOpen ? "질문 마감하기" : "다시 열기"}
                      </button>
                  )}
                  <button
                    type="button"
                    aria-pressed={inviteOpen}
                    className={`sticker-btn rounded-full px-4 py-1.5 text-sm font-bold ${
                      inviteOpen
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface)]"
                    }`}
                    onClick={() => setShowInvite(!inviteOpen)}
                  >
                    📱 청중 초대 QR
                  </button>
                  {data.canModerate ? (
                    <span className="inline-flex items-center gap-2 text-sm font-bold">
                      🎤 발표자 모드 켜짐
                      {presenterToken && (
                        <button
                          type="button"
                          className="sticker-btn rounded-full bg-[var(--surface)] px-3 py-1 text-sm font-bold"
                          onClick={() => {
                            setPresenterToken(null);
                            saveLocal("qa-presenter-token", "");
                            setNotice("발표자 모드를 껐어요.");
                          }}
                        >
                          끄기
                        </button>
                      )}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="sticker-btn rounded-full bg-[var(--surface)] px-4 py-1.5 text-sm font-bold"
                      onClick={() => setShowPresenterForm((v) => !v)}
                    >
                      🎤 발표자 모드
                    </button>
                  )}
                </div>
              )}

              {!data.canModerate && showPresenterForm && (
                <form
                  onSubmit={submitUnlock}
                  className="sticker pop-in mt-4 flex flex-wrap items-center gap-2 p-4"
                >
                  <label className="font-display text-lg" htmlFor="presenter-token">
                    발표자 토큰
                  </label>
                  <input
                    {...FIELDS.getState.presenterToken}
                    id="presenter-token"
                    aria-label="발표자 토큰"
                    autoComplete="off"
                    className="min-w-0 flex-1 rounded-full border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-2 font-mono text-sm"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="세션을 열 때 발급된 토큰 붙여넣기"
                  />
                  <button
                    type="submit"
                    disabled={unlockPresenter.isPending}
                    className="sticker-btn rounded-full bg-[var(--accent)] px-5 py-2 font-display text-lg text-[var(--on-accent)]"
                  >
                    열기
                  </button>
                  <span className="w-full text-sm text-[var(--dim)]">
                    세션을 열 때 발급된 발표자 토큰을 입력하면 질문을 크게 띄우고
                    답변 완료·숨기기를 할 수 있어요.
                  </span>
                </form>
              )}

              {data.canCreateSession && showNewSession && (
                <form onSubmit={submitSession} className="sticker pop-in mt-4 p-5">
                  <SessionFields
                    title={newTitle}
                    prompt={newPrompt}
                    setTitle={setNewTitle}
                    setPrompt={setNewPrompt}
                  />
                  <button
                    type="submit"
                    disabled={createSession.isPending}
                    className="sticker-btn mt-4 w-full rounded-full bg-[var(--accent)] px-5 py-3 font-display text-lg text-[var(--on-accent)]"
                  >
                    새 세션 열기
                  </button>
                </form>
              )}

              {inviteOpen && (
                <InvitePanel
                  key={data.shareUrl ?? "no-share-url"}
                  shareUrl={data.shareUrl}
                  canEdit={data.canModerate}
                  saving={setShareUrl.isPending}
                  onSave={(url) =>
                    setShareUrl.mutate({ sessionId: activeSession.id, url })
                  }
                  onShowBig={() => setShowQrBig(true)}
                  onNotice={setNotice}
                />
              )}
            </header>

            {spotlight && (
              <section
                aria-label="지금 이야기 중인 글"
                className="sticker pop-in mt-6 bg-[var(--sunny)] p-5 text-[#3d2a00]"
              >
                <p className="font-display text-lg">📌 지금 이야기 중</p>
                <p className="mt-2 text-2xl font-bold leading-snug">{spotlight.body}</p>
                <p className="mt-2 font-bold">
                  {spotlight.emoji} {spotlight.nickname}
                  <span className="ml-2 font-medium opacity-70">
                    ♥ 공감 {spotlight.likeCount}
                  </span>
                </p>
                {data.canModerate && (
                  <button
                    type="button"
                    className="sticker-btn mt-3 rounded-full bg-white px-4 py-1.5 text-sm font-bold text-[#3d2a00]"
                    onClick={() =>
                      setSpotlight.mutate({
                        sessionId: activeSession.id,
                        questionId: null,
                      })
                    }
                  >
                    크게 띄우기 내리기
                  </button>
                )}
              </section>
            )}

            <section aria-label="질문·의견 남기기" className="sticker mt-6 p-5">
              <NicknamePicker identity={identity} applyIdentity={applyIdentity} />
              <p className="mt-2 text-sm text-[var(--dim)]">
                닉네임은 자동으로 뽑아 드렸어요. 마음에 안 들면 직접 지어도 좋아요. 로그인 없이 바로 참여해요.
              </p>

              <form onSubmit={submitPost} className="mt-4">
                <div className="flex gap-2" role="group" aria-label="글 종류">
                  <button
                    type="button"
                    aria-pressed={kind === "question"}
                    className={`sticker-btn flex-1 rounded-full px-4 py-2 font-display text-lg ${
                      kind === "question"
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface)]"
                    }`}
                    onClick={() => setKind("question")}
                  >
                    🙋 질문
                  </button>
                  <button
                    type="button"
                    aria-pressed={kind === "opinion"}
                    className={`sticker-btn flex-1 rounded-full px-4 py-2 font-display text-lg ${
                      kind === "opinion"
                        ? "bg-[var(--coral)] text-white"
                        : "bg-[var(--surface)]"
                    }`}
                    onClick={() => setKind("opinion")}
                  >
                    💡 의견
                  </button>
                </div>
                <textarea
                  {...FIELDS.postQuestion.body}
                  aria-label={kind === "question" ? "질문 내용" : "의견 내용"}
                  className="mt-3 w-full resize-none rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base"
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={
                    kind === "question"
                      ? "궁금한 점을 편하게 물어보세요"
                      : "떠오른 생각, 반박, 보탤 이야기를 남겨보세요"
                  }
                  disabled={!activeSession.isOpen}
                />
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-sm text-[var(--dim)]">{body.length}/500</span>
                  <button
                    type="submit"
                    disabled={post.isPending || !activeSession.isOpen}
                    className="sticker-btn rounded-full bg-[var(--accent)] px-6 py-2.5 font-display text-lg text-[var(--on-accent)]"
                  >
                    {activeSession.isOpen
                      ? kind === "question"
                        ? "질문 올리기"
                        : "의견 올리기"
                      : "마감된 세션이에요"}
                  </button>
                </div>
              </form>
            </section>

            {notice && (
              <p role="status" className="mt-4 text-center font-bold text-[var(--accent)]">
                {notice}
              </p>
            )}

            <section aria-label="질문·의견 목록" className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl">모두의 이야기</h2>
                <div className="flex gap-2" role="group" aria-label="정렬">
                  <button
                    type="button"
                    aria-pressed={sort === "likes"}
                    className={`sticker-btn rounded-full px-4 py-1.5 text-sm font-bold ${
                      sort === "likes"
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface)]"
                    }`}
                    onClick={() => setSort("likes")}
                  >
                    ♥ 공감순
                  </button>
                  <button
                    type="button"
                    aria-pressed={sort === "new"}
                    className={`sticker-btn rounded-full px-4 py-1.5 text-sm font-bold ${
                      sort === "new"
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface)]"
                    }`}
                    onClick={() => setSort("new")}
                  >
                    최신순
                  </button>
                </div>
              </div>

              {questions.length === 0 && (
                <div className="sticker mt-4 p-6 text-center">
                  <p className="text-4xl" aria-hidden="true">🌱</p>
                  <p className="mt-2 font-bold">아직 아무 글도 없어요.</p>
                  <p className="text-[var(--dim)]">
                    첫 질문의 주인공이 되어 보세요. 다른 분들의 글도 새로고침 없이 바로바로 올라와요.
                  </p>
                </div>
              )}

              <ul className="mt-4 space-y-4">
                {questions.map((q) => (
                  <li
                    key={q.id}
                    className={`sticker pop-in p-4 ${
                      q.status === "hidden" ? "opacity-60" : ""
                    } ${q.status === "answered" ? "bg-[var(--bg)]" : ""}`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg">
                        {q.emoji} {q.nickname}
                      </span>
                      <span
                        className={`rounded-full border-2 border-[var(--border)] px-2.5 py-0.5 text-xs font-bold ${
                          q.kind === "question"
                            ? "bg-[var(--accent)] text-[var(--on-accent)]"
                            : "bg-[var(--coral)] text-white"
                        }`}
                      >
                        {q.kind === "question" ? "질문" : "의견"}
                      </span>
                      {q.status === "answered" && (
                        <span className="rounded-full border-2 border-[var(--border)] bg-[var(--mint)] px-2.5 py-0.5 text-xs font-bold text-[#0b2e25]">
                          ✓ 답변 완료
                        </span>
                      )}
                      {q.status === "hidden" && (
                        <span className="rounded-full border-2 border-[var(--border)] bg-[var(--sunny)] px-2.5 py-0.5 text-xs font-bold text-[#4a3200]">
                          숨김 (발표자에게만 보여요)
                        </span>
                      )}
                      <span className="ml-auto text-sm text-[var(--dim)]">
                        {timeLabel(q.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed">
                      {q.body}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={q.likedByMe}
                        aria-label={`${q.nickname}님의 글에 공감${q.likedByMe ? " 취소" : "하기"}`}
                        className={`sticker-btn rounded-full px-4 py-1.5 font-bold ${
                          q.likedByMe
                            ? "bg-[var(--coral)] text-white"
                            : "bg-[var(--surface)]"
                        }`}
                        disabled={toggleLike.isPending}
                        onClick={() => toggleLike.mutate(q.id)}
                      >
                        {q.likedByMe ? "♥" : "♡"} 공감 {q.likeCount}
                      </button>
                      {data.canModerate && (
                        <>
                          <button
                            type="button"
                            className="sticker-btn rounded-full bg-[var(--sunny)] px-3 py-1.5 text-sm font-bold text-[#4a3200]"
                            onClick={() =>
                              setSpotlight.mutate({
                                sessionId: activeSession.id,
                                questionId:
                                  activeSession.spotlightQuestionId === q.id
                                    ? null
                                    : q.id,
                              })
                            }
                          >
                            📌 크게 띄우기
                          </button>
                          {q.status !== "answered" ? (
                            <button
                              type="button"
                              className="sticker-btn rounded-full bg-[var(--mint)] px-3 py-1.5 text-sm font-bold text-[#0b2e25]"
                              onClick={() =>
                                setStatus.mutate({ questionId: q.id, status: "answered" })
                              }
                            >
                              ✓ 답변 완료
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="sticker-btn rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-bold"
                              onClick={() =>
                                setStatus.mutate({ questionId: q.id, status: "open" })
                              }
                            >
                              답변 대기로 되돌리기
                            </button>
                          )}
                          {q.status !== "hidden" ? (
                            <button
                              type="button"
                              className="sticker-btn rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-bold"
                              onClick={() =>
                                setStatus.mutate({ questionId: q.id, status: "hidden" })
                              }
                            >
                              숨기기
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="sticker-btn rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-bold"
                              onClick={() =>
                                setStatus.mutate({ questionId: q.id, status: "open" })
                              }
                            >
                              다시 보이기
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>

      {showQrBig && data?.shareUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="청중 초대 QR 크게 보기"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-white p-6 pb-safe text-center text-[#221c4e]"
        >
          <p className="font-display text-3xl leading-tight">
            {activeSession?.title ?? "발표 후 실시간 소통"}
          </p>
          <p className="text-lg font-bold">
            폰 카메라로 QR을 스캔해 질문과 의견을 남겨 주세요
          </p>
          <div className="rounded-3xl border-4 border-[#221c4e] bg-white p-4">
            <QRCode
              value={data.shareUrl}
              size={512}
              title="청중 초대 QR 코드"
              style={{ width: "min(76vw, 56vh)", height: "auto" }}
            />
          </div>
          <p className="max-w-full break-all text-sm text-[#6f6a94]">
            {data.shareUrl}
          </p>
          <button
            type="button"
            autoFocus
            className="sticker-btn rounded-full bg-[#221c4e] px-6 py-2.5 font-display text-lg text-white"
            onClick={() => setShowQrBig(false)}
          >
            닫기
          </button>
        </div>
      )}
    </div>
  );
}

// Audience invite panel: shows the QR code and copyable link for the public
// share link the presenter pasted from the Muse app's share sheet. The page
// never reads its own address — inside the app that is an internal gateway
// URL, not the link the audience can open.
function InvitePanel({
  shareUrl,
  canEdit,
  saving,
  onSave,
  onShowBig,
  onNotice,
}: {
  shareUrl: string | null;
  canEdit: boolean;
  saving: boolean;
  onSave: (url: string | null) => void;
  onShowBig: () => void;
  onNotice: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState(shareUrl ?? "");
  const [copied, setCopied] = useState(false);
  const [formError, setFormError] = useState("");

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard can be blocked in some webviews; fall back to a temp field.
      const field = document.createElement("textarea");
      field.value = shareUrl;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const ok = document.execCommand("copy");
      field.remove();
      if (!ok) {
        onNotice("링크 복사가 막혀 있어요. 링크를 길게 눌러 직접 복사해 주세요.");
        return;
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = input.trim();
    if (!value) {
      setFormError("공유 링크를 붙여넣어 주세요.");
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      setFormError("링크 형식이 맞지 않아요. 공유 링크 전체를 붙여넣어 주세요.");
      return;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      setFormError("http 또는 https로 시작하는 공유 링크를 붙여넣어 주세요.");
      return;
    }
    setFormError("");
    onSave(value);
  };

  return (
    <section aria-label="청중 초대" className="sticker pop-in mt-4 p-5">
      <h2 className="font-display text-xl">📱 청중 초대</h2>

      {shareUrl && !editing && (
        <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="shrink-0 rounded-2xl border-2 border-[var(--border)] bg-white p-3">
            <QRCode
              value={shareUrl}
              size={176}
              title="청중 초대 QR 코드"
              style={{ width: 176, height: 176 }}
            />
          </div>
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <p className="font-bold">
              폰 카메라로 QR을 스캔하면 로그인 없이 바로 들어와요.
            </p>
            <p className="mt-1 break-all text-sm text-[var(--dim)]">{shareUrl}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <button
                type="button"
                className="sticker-btn rounded-full bg-[var(--accent)] px-4 py-2 font-bold text-[var(--on-accent)]"
                onClick={copyLink}
              >
                {copied ? "✓ 복사됐어요" : "링크 복사"}
              </button>
              <button
                type="button"
                className="sticker-btn rounded-full bg-[var(--sunny)] px-4 py-2 font-bold text-[#4a3200]"
                onClick={onShowBig}
              >
                QR 크게 띄우기
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="sticker-btn rounded-full bg-[var(--surface)] px-4 py-2 font-bold"
                  onClick={() => {
                    setInput(shareUrl);
                    setEditing(true);
                  }}
                >
                  링크 바꾸기
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {(!shareUrl || editing) &&
        (canEdit ? (
          <form onSubmit={submit} className="mt-2">
            {!shareUrl && (
              <p className="text-[var(--dim)]">
                아직 초대 링크가 없어요. ① Muse 앱에서 이 페이지의 공유 버튼을
                눌러 링크를 복사하고 ② 아래에 붙여넣어 저장하면 QR 코드가
                만들어져요. 발표 화면에 QR을 크게 띄워 청중이 스캔하게 하세요.
              </p>
            )}
            <label className="mt-3 block font-display text-lg" htmlFor="share-url">
              공유 링크
            </label>
            <input
              {...FIELDS.setShareUrl.url}
              id="share-url"
              aria-label="공유 링크"
              autoComplete="off"
              inputMode="url"
              className="mt-1 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-sm"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="공유 버튼에서 복사한 링크 붙여넣기"
            />
            {formError && (
              <p role="alert" className="mt-2 font-bold text-[var(--coral)]">
                {formError}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={saving}
                className="sticker-btn rounded-full bg-[var(--accent)] px-5 py-2.5 font-display text-lg text-[var(--on-accent)]"
              >
                저장하고 QR 만들기
              </button>
              {editing && (
                <button
                  type="button"
                  className="sticker-btn rounded-full bg-[var(--surface)] px-4 py-2 font-bold"
                  onClick={() => setEditing(false)}
                >
                  취소
                </button>
              )}
              {shareUrl && (
                <button
                  type="button"
                  disabled={saving}
                  className="sticker-btn rounded-full bg-[var(--surface)] px-4 py-2 font-bold"
                  onClick={() => onSave(null)}
                >
                  링크 지우기
                </button>
              )}
            </div>
          </form>
        ) : (
          <p className="mt-2 text-[var(--dim)]">
            발표자가 초대 링크를 등록하면 여기에 QR 코드가 떠요.
          </p>
        ))}
    </section>
  );
}

function NicknamePicker({
  identity,
  applyIdentity,
}: {
  identity: { nickname: string; emoji: string };
  applyIdentity: (next: { nickname: string; emoji: string }) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="이모지 바꾸기"
        title="이모지 바꾸기"
        className="sticker-btn flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--bg)] text-2xl"
        onClick={() => applyIdentity({ ...identity, emoji: pick(CHARACTERS).emoji })}
      >
        {identity.emoji}
      </button>
      <input
        {...FIELDS.postQuestion.nickname}
        aria-label="닉네임"
        className="min-w-0 flex-1 rounded-full border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-2 font-display text-lg"
        value={identity.nickname}
        onChange={(e) => applyIdentity({ ...identity, nickname: e.target.value })}
        placeholder="유쾌한 닉네임"
      />
      <button
        type="button"
        aria-label="닉네임 뽑기"
        className="sticker-btn shrink-0 rounded-full bg-[var(--sunny)] px-4 py-2 font-bold text-[#4a3200]"
        onClick={() => applyIdentity(randomIdentity())}
      >
        🎲 뽑기
      </button>
    </div>
  );
}

function SessionFields({
  title,
  prompt,
  setTitle,
  setPrompt,
}: {
  title: string;
  prompt: string;
  setTitle: (v: string) => void;
  setPrompt: (v: string) => void;
}) {
  return (
    <>
      <label className="block font-display text-lg" htmlFor="session-title">
        세션 제목
      </label>
      <input
        {...FIELDS.createSession.title}
        id="session-title"
        className="mt-1 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-2.5"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="예: 공부의 종말 — 발표 후 토론"
      />
      <label className="mt-4 block font-display text-lg" htmlFor="session-prompt">
        토론 주제 한 줄 (선택)
      </label>
      <input
        {...FIELDS.createSession.prompt}
        id="session-prompt"
        className="mt-1 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-2.5"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="예: AI 시대, 우리는 무엇을 배워야 할까요?"
      />
    </>
  );
}
