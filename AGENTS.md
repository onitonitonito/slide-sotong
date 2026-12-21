# AGENTS.md — slide-sotong 에이전트 조작 가이드

이 문서는 코딩 에이전트(Codex, Muse 등)가 이 레포지토리만 보고
slide-sotong 앱을 이해하고 수정·배포할 수 있도록 쓴 조작 방법이다.
사람용 설명은 README.md를 먼저 읽어라.

## 1. 이 앱이 무엇인가

발표 후 청중이 QR 코드로 접속해 로그인 없이 질문·의견을 남기고,
실시간으로 토론하는 웹앱이다. Next.js(App Router) 모노리스이며
Vercel + Neon Postgres에 배포해 Muse 없이 단독으로 작동한다.

- 발표자: 토론 세션을 열고(발표자 토큰 발급), 질문을 크게 띄우고
  (스포트라이트), 답변 완료/숨기기/질문 마감·다시 열기를 한다.
- 청중: 자동 이모지 + 자동 생성 닉네임(직접 변경·다시 뽑기 가능)으로
  질문/의견을 남기고 공감 버튼을 누른다.
- 실시간 갱신: WebSocket이 아니라 3초 폴링(`POST /api/state`)이다.

## 2. 구조 (모노리스)

```
app/page.tsx            메인 페이지 (동적 렌더링, force-dynamic)
app/layout.tsx          루트 레이아웃
app/providers.tsx       TanStack Query Provider
app/globals.css         Tailwind 4 + 테마
app/api/*/route.ts      API 라우트 8개 (아래 표)
components/App.tsx      전체 UI 단일 파일 ("use client")
lib/api.ts              fetch 기반 클라이언트 + State 타입
lib/server.ts           토큰 해시, 발표자 검증, 속도 제한, 오류 응답 헬퍼
lib/db/schema.ts        Drizzle 스키마 (Postgres)
lib/db/index.ts         Neon 연결 (DATABASE_URL, 지연 초기화)
drizzle/0001_initial.sql 초기 테이블 SQL
drizzle.config.ts       Drizzle Kit 설정
```

원본(Muse 스페이스 런타임)과의 대응: 액션 RPC → `lib/api.ts` fetch,
`defineAction` 8개 → `app/api/*/route.ts`, 주입형 SQLite → Neon Postgres,
`ctx.viewer.isOwner` → 세션 생성 시 발표자 토큰 발급,
로컬 tgz 의존성 → npm 공개 패키지(react-qr-code 등).

## 3. API 라우트 8개

| 엔드포인트 | 권한 | 비고 |
|---|---|---|
| `POST /api/state` | 누구나 | 세션+질문+공감 수. 공감은 SQL GROUP BY 집계. 초대 링크 기본값은 요청 origin |
| `POST /api/sessions` | 누구나 | 세션 생성 + 128비트 발표자 토큰 발급(해시만 저장). IP 속도 제한(시간당 10회) |
| `POST /api/session-open` | 발표자 토큰 | 질문 마감/다시 열기 |
| `POST /api/questions` | 누구나 | 닉네임 24자·본문 500자. IP 속도 제한(분당 20회), 마감 세션 거부 |
| `POST /api/likes` | 누구나 | 공감 토글. 글 존재·숨김·세션 마감 검증 |
| `POST /api/question-status` | 발표자 토큰 | open/answered/hidden |
| `POST /api/spotlight` | 발표자 토큰 | 크게 띄우기. 질문의 세션 소속 검증 |
| `POST /api/share-url` | 발표자 토큰 | 초대 링크 저장/삭제. sessionId 필수 |

요청/응답 형태는 `lib/api.ts`의 타입이 기준이다. 오류는 `{ error: "한국어 메시지" }`
와 HTTP 상태 코드로 돌아오고, 클라이언트가 메시지를 그대로 보여준다.

## 4. 데이터 모델 (lib/db/schema.ts, Drizzle/Postgres)

- `sessions`: id(serial), title, prompt, is_open(boolean), spotlight_question_id,
  presenter_code_hash, created_at(timestamptz)
- `questions`: session_id, nickname, emoji, kind(question|opinion), body,
  status(open|answered|hidden), created_at. session_id 인덱스 있음
- `likes`: question_id, voter_key, created_at. (question_id, voter_key) 유니크
- `settings`: key, value. `share_url` 키에 초대 링크 오버라이드 저장

외래키 제약은 없다. 테이블 생성은 `drizzle/0001_initial.sql` 또는 `npm run db:push`.

## 5. 환경변수와 배포

- `DATABASE_URL` 하나만 필요하다. Neon 연결 문자열이며 코드에 넣지 않는다.
  `.env.example` 참고. Vercel에서 Neon을 연결하면 자동 주입된다.
- DB 클라이언트는 지연 초기화라 `DATABASE_URL` 없이도 `next build`가 성공한다.
  페이지는 `force-dynamic`이다. 이 두 가지를 깨지 마라.
- 배포: Vercel에 GitHub 레포 연결 → Storage에서 Neon 연결 →
  테이블 생성(SQL 실행 또는 db:push) → Deploy. 상세는 README "Vercel 배포 절차".
- 로컬: `npm install`, `.env.local`에 DATABASE_URL, `npm run db:push`, `npm run dev`.
  검증: `npm run typecheck`, `npm run build`.

## 6. 클라이언트 동작 (components/App.tsx)

- 자동 이모지 + 닉네임: 캐릭터 20종 × 형용사 15종. 직접 변경·다시 뽑기 가능.
- localStorage: 닉네임, voterKey, 발표자 토큰.
- TanStack Query 3초 폴링, 공감순/최신순 정렬, 스포트라이트 표시.
- 청중 초대 QR 패널: react-qr-code, 링크 복사, QR 크게 띄우기.
  초대 링크 기본값은 서버가 주는 배포 origin이라 붙여넣기가 필요 없다.

## 7. 알려진 주의점

1. 발표자 토큰은 세션 생성 시 화면에 평문 표시되고 localStorage에 저장되며
   만료·폐기 수단이 없다. 발표마다 새 세션으로 교체하는 것이 안전하다.
2. 누구나 세션을 만들 수 있다(소유자 인증 제거의 대가). 속도 제한만 있다.
   필요하면 세션 생성에 관리자 비밀키 환경변수를 추가하라.
3. voterKey가 클라이언트 생성값이라 값을 바꾸면 공감 중복이 가능하다.
4. 속도 제한은 서버리스 인스턴스 단위 in-memory best-effort다.
5. shareUrl 오버라이드는 세션별이 아닌 전역 1개다.
6. 토큰 해시는 솔트 없는 SHA-256이지만 토큰이 128비트 무작위라 실질 위험은 낮다.

## 8. 에이전트 작업 규칙

- 수정 전 README.md와 이 문서를 읽고 실제 코드와 대조하라.
  문서와 코드가 다르면 코드를 믿고 문서를 고쳐라.
- 발표자 토큰 평문, DATABASE_URL 실제 값, 실제 토론 데이터를 커밋하지 마라.
- 닉네임·질문·공감·발표자 모드·QR 패널 동작을 깨지 마라. 청중 흐름
  (로그인 없이 QR 접속)과 발표자 흐름(세션 생성 → QR → 질문 관리)을 모두 확인하라.
- 스키마를 바꾸면 `drizzle/`에 마이그레이션 SQL을 추가하고 README 릴리즈에 적어라.
- 커밋 메시지는 한국어로, 무엇을 왜 바꿨는지 한 줄로 써라.
- 변경 후 `npm run typecheck`와 `npm run build`를 돌려 확인하라.
