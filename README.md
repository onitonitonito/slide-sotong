# slide-sotong

![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?logo=drizzle&logoColor=black)
![Neon Postgres](https://img.shields.io/badge/Neon-Postgres-00E599?logo=postgresql&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Deploy-black?logo=vercel)
![React Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)

🦊 PPT 발표 후 청중과 소통하는 실시간 앱 — 질문, 의견, 느낌 실시간 공유

발표가 끝나면 청중이 QR 코드로 접속해 **로그인 없이** 질문과 의견을 남기고,
발표자는 질문을 크게 띄우고 답변 완료·숨기기·마감을 하며 실시간 토론을 진행합니다.
닉네임은 자동 이모지 + 자동 생성 닉네임이 기본이고, 직접 유쾌한 닉으로 바꿀 수도 있습니다.

> 이 버전은 Muse 스페이스 런타임 전용이던 원본을 **Next.js 모노리스**로 이식한 것입니다.
> 화면·API·DB 접근이 한 프로젝트에 들어 있고, Vercel에 배포하면 Muse 없이 단독으로 작동합니다.

<p align="center">
  <img src="docs/images/invite-qr-panel.svg" width="420" alt="청중 초대 QR 패널과 지금 이야기 중 스포트라이트 화면">
  <img src="docs/images/audience-wall.svg" width="420" alt="자동 닉네임, 질문·의견 입력, 모두의 이야기 목록 화면">
</p>
<p align="center"><em>왼쪽: 발표자 화면의 청중 초대 QR 패널과 크게 띄운 질문 · 오른쪽: 청중의 닉네임·질문 입력과 모두의 이야기</em></p>

## 기술 스택

| 영역 | 기술 | 역할 |
|---|---|---|
| 프레임워크 | Next.js 15 (App Router) | 화면 + API 라우트를 한 프로젝트(모노리스)로 |
| UI | React 19, Tailwind CSS 4 | 토론 벽, 닉네임 피커, QR 초대 패널 |
| 데이터 페칭 | TanStack Query 5 | 3초 폴링으로 실시간 갱신 |
| API | Next.js Route Handlers (`app/api/*`) | 원본 서버 액션 8개를 REST 엔드포인트로 이식 |
| 검증 | Zod 4 | 요청 본문 검증, 한국어 오류 메시지 |
| ORM | Drizzle ORM 0.45 | 타입 안전한 쿼리, 공감 수 SQL 집계 |
| 데이터베이스 | Neon Postgres (무료) | 서버리스 Postgres, Vercel 연동 시 `DATABASE_URL` 자동 주입 |
| QR | react-qr-code 2 | 청중 초대 QR 생성 (npm 공개 패키지) |
| 배포 | Vercel | GitHub 레포 연결 시 푸시마다 자동 배포 |

### 왜 Neon Postgres인가

- Vercel은 서버리스라 DB를 안에 들고 있지 않습니다. DB는 밖에 두고 API 함수가
  필요할 때만 연결합니다.
- Neon은 서버리스 Postgres로, Vercel 대시보드에서 클릭 몇 번으로 연결되고
  `DATABASE_URL` 환경변수가 자동 주입됩니다. 무료 플랜으로 발표용 규모는 충분합니다.
- 연결 정보는 환경변수 `DATABASE_URL`로만 받습니다. 코드에 비밀값이 없습니다.

## 폴더 구조

```
slide-sotong/
├── AGENTS.md                  # 코딩 에이전트용 조작 가이드
├── README.md                  # 이 문서
├── package.json
├── next.config.ts
├── drizzle.config.ts          # Drizzle Kit 설정 (마이그레이션 생성/적용)
├── .env.example               # DATABASE_URL 예시 (실제 값 금지)
├── app/
│   ├── layout.tsx             # 루트 레이아웃, 메타데이터
│   ├── providers.tsx          # TanStack Query Provider
│   ├── page.tsx               # 메인 페이지 (동적 렌더링)
│   ├── globals.css            # Tailwind + 테마 (Jua/Noto Sans KR)
│   └── api/                   # Route Handlers (원본 액션 8개)
│       ├── state/route.ts         # getState
│       ├── sessions/route.ts      # createSession
│       ├── session-open/route.ts  # setSessionOpen
│       ├── questions/route.ts     # postQuestion
│       ├── likes/route.ts         # toggleLike
│       ├── question-status/route.ts # setQuestionStatus
│       ├── spotlight/route.ts     # setSpotlight
│       └── share-url/route.ts     # setShareUrl
├── docs/images/               # README 이미지 (스크린샷, 구조·흐름 다이어그램)
├── components/
│   └── App.tsx                # 전체 UI (원본 UI 로직 재사용)
├── lib/
│   ├── api.ts                 # fetch 기반 클라이언트 (원본 RPC 교체)
│   ├── server.ts              # 토큰 해시, 발표자 검증, 속도 제한 등 공용 헬퍼
│   └── db/
│       ├── index.ts           # Neon 연결 (DATABASE_URL, 지연 초기화)
│       └── schema.ts          # Drizzle 스키마 (Postgres)
└── drizzle/
    └── 0001_initial.sql       # 초기 테이블 생성 SQL
```

## 작동 구조와 기능

### 구조

![작동 구조 다이어그램](docs/images/architecture.svg)

```
청중 폰 / 발표자 노트북
        │  HTTPS (공개 주소, QR 접속)
        ▼
Vercel (Next.js 모노리스)
  ├─ 화면 (React) ── 3초 폴링 ──▶ API 라우트 8개
  └─ API 함수 (서버리스, 필요할 때만 깨어남)
        │  DATABASE_URL
        ▼
Neon Postgres (sessions / questions / likes / settings)
```

- 실시간 갱신은 WebSocket이 아니라 **3초 폴링**입니다. 별도 실시간 서버가 필요 없습니다.
- 데이터는 Neon에 계속 남아 있습니다. Vercel 함수가 잠들어도 사라지지 않습니다.
- 초대 QR은 기본적으로 **배포 주소 자체**를 가리킵니다. 붙여넣기 단계 없이
  배포 직후부터 QR이 작동합니다. 커스텀 도메인을 쓰면 발표자 모드에서 바꿀 수 있습니다.

### 청중 기능

- QR 스캔 → 로그인 없이 바로 입장
- 자동 이모지 + 자동 생성 닉네임 (캐릭터 20종 × 형용사 15종), 직접 변경·다시 뽑기 가능
- 질문/의견 남기기 (닉네임 24자, 본문 500자 제한)
- 다른 사람 글에 공감 버튼, 공감순/최신순 정렬
- 새 글은 새로고침 없이 3초 안에 표시

### 발표자 기능

- 토론 세션 열기 → **발표자 토큰**(128비트 무작위) 발급, 해시만 DB에 저장
- 질문 크게 띄우기(스포트라이트), 답변 완료, 숨기기, 질문 마감/다시 열기
- 청중 초대 QR 크게 띄우기(전체 화면), 링크 복사
- 다른 기기(발표용 노트북)에서 토큰 입력으로 발표자 모드 열기
- 세션은 발표별로 분리되어 이전 발표 질문과 섞이지 않음

### API 엔드포인트

| 엔드포인트 | 원본 액션 | 권한 | 설명 |
|---|---|---|---|
| `POST /api/state` | getState | 누구나 | 세션 목록 + 질문 + 공감 수(SQL 집계) + 초대 링크 |
| `POST /api/sessions` | createSession | 누구나(토큰 발급) | 세션 생성, 발표자 토큰 발급 |
| `POST /api/session-open` | setSessionOpen | 발표자 토큰 | 질문 마감/다시 열기 |
| `POST /api/questions` | postQuestion | 누구나 | 질문/의견 등록 (IP 속도 제한) |
| `POST /api/likes` | toggleLike | 누구나 | 공감 토글 (글 존재·숨김·마감 검증) |
| `POST /api/question-status` | setQuestionStatus | 발표자 토큰 | open/answered/hidden |
| `POST /api/spotlight` | setSpotlight | 발표자 토큰 | 크게 띄우기 (세션 소속 검증) |
| `POST /api/share-url` | setShareUrl | 발표자 토큰 | 초대 링크(공개 주소) 저장/삭제 |

## 사용 방법

![발표 당일 사용 흐름](docs/images/usage-flow.svg)

### 발표자

1. 배포된 공개 주소를 엽니다.
2. 세션 제목(예: "공부의 종말 — 발표 후 토론")과 안내 문구를 적고 **세션 열기**를 누릅니다.
3. 화면에 발급된 **발표자 토큰을 복사해 따로 보관**합니다. 채팅·코드에 올리지 마세요.
   다른 기기에서 발표자 모드를 열 때 필요합니다.
4. **청중 초대 QR** 패널에서 QR을 크게 띄워 청중이 스캔하게 합니다.
5. 질문이 올라오면 크게 띄우기 / 답변 완료 / 숨기기로 진행하고, 끝나면 질문을 마감합니다.
6. 발표용 노트북 등 다른 기기에서는 같은 주소를 열고 **발표자 모드**에 토큰을 입력합니다.

### 청중

1. 발표 화면의 QR을 폰으로 스캔합니다.
2. 자동 닉네임을 그대로 쓰거나, 주사위를 눌러 다시 뽑거나, 직접 닉네임을 짓습니다.
3. 질문 또는 의견을 골라 내용을 남깁니다.
4. 마음에 드는 글에 공감 버튼을 누릅니다.

### 로컬 개발

```bash
npm install
cp .env.example .env.local   # DATABASE_URL에 Neon 연결 문자열 입력
npm run db:push              # 테이블 생성 (또는 drizzle/0001_initial.sql 실행)
npm run dev                  # http://localhost:3000
npm run typecheck            # 타입 검사
npm run build                # 프로덕션 빌드 (DATABASE_URL 없이도 빌드 가능)
```

## Vercel 배포 절차

1. **레포 연결**: [Vercel](https://vercel.com/new)에서 GitHub 레포
   `onitonitonito/slide-sotong`을 Import 합니다. 프레임워크는 Next.js로 자동 인식됩니다.
2. **Neon 연결**: Vercel 프로젝트 → **Storage** 탭 → **Create Database** →
   **Neon**을 선택해 연결합니다. `DATABASE_URL` 환경변수가 자동으로 주입됩니다.
   (Neon 콘솔에서 직접 만든 DB라면 프로젝트 Settings → Environment Variables에
   `DATABASE_URL`을 직접 넣어도 됩니다.)
3. **테이블 생성**: Neon 콘솔의 SQL Editor에서 `drizzle/0001_initial.sql` 내용을
   실행하거나, 로컬에서 `DATABASE_URL`을 넣고 `npm run db:push`를 실행합니다.
4. **배포**: Deploy를 누릅니다. 이후 `main`에 푸시할 때마다 자동 재배포됩니다.
5. **확인**: 배포 주소에 접속해 세션을 열고, 폰으로 QR을 스캔해 질문이 올라오는지 봅니다.

## 보안 메모

- 발표자 토큰이 유일한 열쇠입니다. 토큰을 아는 사람은 그 세션의 발표자 기능을
  쓸 수 있으니, 발표마다 새 세션을 만들어 토큰을 교체하세요.
- 토큰은 해시(SHA-256)만 저장되고, 코드·레포에 평문이 없습니다.
- `DATABASE_URL`은 Vercel 환경변수에만 넣고 커밋하지 마세요.
- 공개 주소라 누구나 접속할 수 있어 질문 등록·세션 생성에 IP 속도 제한을 넣었습니다.
  (서버리스 인스턴스 단위 best-effort 제한입니다.)
- 청중 닉네임과 질문은 공개 화면에 그대로 보입니다. 개인정보를 적지 않도록 안내하세요.

## 릴리즈 내용

### v1.0.0 — Vercel 배포 가능한 모노리스로 이식 (2026-12-21)

- Muse 스페이스 런타임 결합 제거: 액션 RPC → fetch, `defineAction` → Route Handlers,
  주입형 SQLite → Neon Postgres, 소유자 인증 → 발표자 토큰 발급 방식,
  로컬 tgz 의존성 → npm 공개 패키지.
- 외부 데이터베이스를 **Neon Postgres**로 확정하고 Drizzle 스키마를 Postgres용으로 이식.
  연결은 `DATABASE_URL` 환경변수만 사용, `.env.example` 포함.
- 초대 QR이 배포 주소를 자동으로 가리켜 붙여넣기 단계 제거.
- 보안·검증 보강: 질문 등록/세션 생성 IP 속도 제한, 공감 시 글 존재·숨김·마감 검증,
  스포트라이트 세션 소속 검증, 공감 수 SQL 집계(GROUP BY)로 전체 likes 로딩 제거.
- README/AGENTS.md를 이식 후 구조 기준으로 갱신, Vercel 배포 절차 문서화.
- `DATABASE_URL` 없이도 `next build`가 성공하도록 지연 DB 초기화 + 동적 렌더링 설정.

### v0.2.0 — 청중 초대 QR 패널 (Muse 스페이스 버전)

- 헤더에 청중 초대 QR 패널 추가: 공유 링크 저장, QR 표시, 링크 복사, QR 크게 띄우기.
- 공유 링크를 서버(settings)에 보관해 다른 기기에서도 같은 QR 표시.

### v0.1.0 — 첫 버전 (Muse 스페이스 버전)

- 토론 세션, 자동 이모지+닉네임, 질문/의견, 공감, 실시간 폴링 갱신.
- 발표자 모드: 크게 띄우기, 답변 완료, 숨기기, 마감/다시 열기, 토큰으로 다른 기기 접속.
