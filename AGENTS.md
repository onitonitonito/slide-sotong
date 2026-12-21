# AGENTS.md — slide-sotong 에이전트 조작 가이드

이 문서는 코딩 에이전트(Codex, Muse 등)가 이 레포지토리만 보고
slide-sotong 앱을 이해하고 수정·배포할 수 있도록 쓴 조작 방법이다.
사람용 설명은 README.md를 먼저 읽어라.

## 1. 이 앱이 무엇인가

발표 후 청중이 QR 코드로 접속해 로그인 없이 질문·의견을 남기고,
실시간으로 토론하는 웹앱이다.

- 발표자: 토론 세션을 열고, 질문을 크게 띄우고(스포트라이트),
  답변 완료/숨기기/질문 마감·다시 열기를 한다.
- 청중: 자동 이모지 + 자동 생성 닉네임(직접 변경·다시 뽑기 가능)으로
  질문/의견을 남기고 공감 버튼을 누른다.
- 실시간 갱신: WebSocket이 아니라 3초 폴링(getState)이다.

## 2. 현재 구조의 핵심 제약 (반드시 이해할 것)

이 코드는 원래 Muse(Hatch) TypeScript 스페이스 런타임 전용으로 만들어졌다.
독립 실행형 웹앱이 아니다. 다음 결합 지점 때문에 그대로 Vercel 등에
올려 실행할 수 없다.

| 결합 지점 | 위치 | 외부 배포 시 교체 방법 |
|---|---|---|
| 액션 RPC | `client/src/api.ts`의 `createActionClient` (@hatch/space-sdk/client) | fetch 기반 API 호출로 교체 |
| 서버 액션 | `server/src/actions.ts`의 `defineAction` 8개 | Next.js route handlers 또는 Hono 라우트로 이식 |
| DB 주입 | `ctx.db` (런타임이 주입하는 SQLite) | 호스팅 DB(Vercel Postgres/Neon/Turso 등). Drizzle 스키마는 재사용 가능 |
| 소유자 인증 | `ctx.viewer.isOwner` | 발표자 토큰만으로 운영하거나 별도 로그인 |
| 로컬 의존성 | package.json의 `@hatch/space-sdk`, `react-qr-code`가 `file:` 로컬 tgz 경로 | react-qr-code는 npm 공개 패키지로 교체, SDK는 제거/대체 |
| SDK UI 조각 | `SafeAreaTopScrim`, `spaceQueryClient`, actionFields 매크로 | 제거/대체 |

App.tsx의 UI 로직 대부분과 Drizzle 스키마는 이식 시 재사용 가능하다.
폴링 방식은 그대로 유지할 수 있어 WebSocket은 필수가 아니다.

## 3. 폴더 구조

```
slide-sotong/
├── AGENTS.md            # 이 문서 (에이전트 조작 가이드)
├── README.md            # 사람용 설명: 기술스택, 사용방법, 릴리즈
├── DATA-PLAN.md         # 데이터 모델 설계 메모
├── package.json         # 의존성 (로컬 tgz 경로 주의)
├── bunfig.toml
├── tsconfig.base.json
├── space.json           # Muse 스페이스 런타임 명세 (외부 배포 시 불필요)
├── client/
│   ├── index.html
│   ├── build.mjs
│   ├── tsconfig.json
│   └── src/
│       ├── App.tsx      # 전체 UI 단일 파일 (약 1,120줄)
│       ├── api.ts       # SDK 액션 클라이언트 (이식 시 교체)
│       ├── main.tsx     # 진입점 (spaceQueryClient 결합)
│       ├── theme.css    # Google Fonts(Jua+Noto Sans KR) 외부 로드
│       └── globals.d.ts
├── server/
│   ├── tsconfig.json
│   └── src/
│       ├── actions.ts   # 서버 액션 8개 (이식 시 API 라우트로)
│       └── schema.ts    # Drizzle 스키마
└── drizzle/             # SQLite 마이그레이션 4개 + meta/_journal.json
```

포함하면 안 되는 것: `app.db`(실제 토론 데이터), 빌드 산출물
(`.space-build`, `dist`), `node_modules`, 발표자 토큰 평문.

## 4. 서버 액션 8개 (server/src/actions.ts)

| 액션 | 역할 | 권한 |
|---|---|---|
| `getState` | 세션 목록 + 선택 세션 글 + 공감 수 + 공유 링크 | 누구나 |
| `createSession` | 세션 생성, 128비트 발표자 토큰 발급(해시만 저장) | 소유자 전용 |
| `setSessionOpen` | 질문 마감/다시 열기 | 발표자 토큰 |
| `postQuestion` | 질문/의견 등록 (닉네임 24자, 본문 500자 제한, 마감 세션 거부) | 누구나 |
| `toggleLike` | 공감 토글 (voterKey 기준, DB 유니크 인덱스로 중복 방지) | 누구나 |
| `setQuestionStatus` | open/answered/hidden 전환 | 발표자 토큰 |
| `setSpotlight` | 질문 크게 띄우기 | 발표자 토큰 |
| `setShareUrl` | 공유 링크 저장 (http/https 검증, settings 테이블) | 소유자/발표자 |

모든 쓰기는 `ctx.invalidateQueries()`를 호출한다.

## 5. 데이터 모델 (server/src/schema.ts, Drizzle/SQLite)

- `sessions`: id, title, prompt, is_open, spotlight_question_id,
  presenter_code_hash, created_at
- `questions`: session_id, nickname, emoji, kind, body, status, created_at
- `likes`: question_id, voter_key (유니크 인덱스)
- `settings`: key, value (공유 링크 저장용, 현재 전역 1개)

외래키 제약은 없다.

## 6. 클라이언트 동작 (client/src/App.tsx)

- 자동 이모지 + 닉네임 생성: 캐릭터 20종 × 형용사 15종 조합.
  직접 변경과 다시 뽑기 가능.
- localStorage 저장: 닉네임, voterKey, 발표자 토큰.
- getState 3초 폴링으로 실시간 갱신.
- 정렬: 공감순/최신순.
- 스포트라이트: 발표자가 고른 질문을 크게 표시.
- 청중 초대 QR 패널: react-qr-code로 QR 생성, 링크 복사,
  QR 크게 띄우기(전체 화면) 다이얼로그.
- 발표자 모드: 토큰 입력 폼으로 다른 기기에서도 발표자 권한 획득.

## 7. 알려진 주의점 (고칠 때 함께 볼 것)

1. 발표자 토큰은 세션 생성 시 화면에 평문 표시되고 localStorage에
   저장되며 만료·폐기 수단이 없다. 실제 발표 전에는 새 세션을 만들어
   토큰을 교체하는 편이 안전하다.
2. `toggleLike`는 글 존재·세션 마감·숨김 여부를 검사하지 않고,
   voterKey가 클라이언트 생성값이라 값을 바꾸면 공감 중복이 가능하다.
3. `postQuestion`에 속도 제한/캡차가 없어 공개 배포 시 스팸 방어가 없다.
4. `getState`가 전체 likes 테이블을 모두 읽어 집계하므로 글이 많아지면
   비효율적이다. 집계 쿼리로 개선하라.
5. `setSpotlight`는 해당 글이 같은 세션 소속인지 검증하지 않는다.
6. shareUrl은 세션별이 아닌 전역 1개다.
7. 토큰 해시는 솔트 없는 SHA-256이지만 토큰 자체가 128비트 무작위라
   실질 위험은 낮다.

## 8. 에이전트 작업 규칙

- 수정 전 README.md와 이 문서를 읽고, 실제 코드와 대조하라.
  문서와 코드가 다르면 코드를 믿고 문서를 고쳐라.
- 발표자 토큰 평문, 실제 토론 데이터(app.db), 비밀키를 커밋하지 마라.
- 닉네임·질문·공감·발표자 모드·QR 패널 동작을 깨지 마라.
  기능을 바꿀 때는 청중 흐름(로그인 없이 QR 접속)과 발표자 흐름
  (세션 생성 → QR 띄우기 → 질문 관리)을 모두 확인하라.
- 배포 이식 작업 시 2번 표의 결합 지점 4곳을 순서대로 교체하고,
  7번 주의점 중 toggleLike 검증, 게시 속도 제한, 공감 집계 쿼리,
  세션별 shareUrl, 토큰 만료/재발급을 함께 반영하라.
- 커밋 메시지는 한국어로, 무엇을 왜 바꿨는지 한 줄로 써라.
- README의 릴리즈 내용에 변경 사항을 버전 단위로 추가하라.
