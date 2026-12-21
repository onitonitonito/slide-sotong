# Data Plan

## Context provenance
- `발표가 끝나면 QR코드로 접속해서 질문이나 의견을 남기고 실시간 토론할수 있는 별도의 페이지를 만들어서 실시간 소통할수 있는 페이지를 만들어라 ---- 즉, 서버로 띄워서, 통신할수 있는 앱 말이야.` (verbatim build request; the artifact itself is the page audience members open from the QR code the presenter shows)
- `리포 생성완료, 아직 첫 커밋 전 --- https://github.com/onitonitonito/slide-sotong` / `레포지토리는 공개로 하고, 앱이름은 slide-sotong 으로하자 --- README는 기술스택뱃지를 포함해서 기술스택, 폴더구조, 작동구조와기능, 사용방법(상세히), 릴리즈내용(상세)를 포함해서 작성하자` (verbatim edit request; `README.md` at the artifact root documents the app for the public GitHub repo the user created, with shields.io tech badges, folder structure, how-it-works/features, detailed usage, and detailed release notes; `.gitignore` keeps the live database, build output, and audit artifacts out of the first commit. The repo URL is the one the user supplied verbatim.)
- `공유링크와 QR 패널을 추가해줘` (verbatim edit request, after the presenter could not find any share link or QR in the page; the header now has an audience-invite panel. The share link itself still comes from the shell's share sheet — the presenter pastes it once, it is stored in the `settings` table, and the panel draws its QR code with `react-qr-code`, offers link copy, and a full-screen big-QR view for the presentation screen. The page never reads its own address, which inside the app is an internal gateway URL.)
- `닉네임은 자동생성 닉을 쓰던가 본인이 직접 유쾌한 닉을 지정할수 도 있게, 맨앞에는 자동 이모지를 추가해서 캐쥬얼한 분위기를 만든다.` (verbatim build request; auto-generated playful Korean nickname with an auto emoji prefix, editable by the user, no login)
- `질문·의견 남기기 (텍스트 입력)` / `실시간 목록 갱신: 다른 사람 질문이 새로고침 없이 바로 표시` / `공감(좋아요) 버튼으로 질문 우선순위 표시` / `발표자 화면: 질문을 크게 띄우고, 답변 완료 표시, 부적절한 글 숨기기` / `발표 세션별로 방을 나눠 이전 발표 질문과 섞이지 않게 함` (assistant proposal explicitly approved by the user with `승인때린다`; these five capabilities define the scope)

## Tested sources
### Google Fonts (Jua + Noto Sans KR)
**Used by**: client theme.css @import only (typography, no data)
**Test command**: `curl -s -A "Mozilla/5.0" "https://fonts.googleapis.com/css2?family=Jua&family=Noto+Sans+KR:wght@400;500;700;900&display=swap" | head -30`
**Sample output**: `@font-face { font-family: 'Jua'; ... src: url(https://fonts.gstatic.com/s/jua/v18/co3KmW9ljjAjcw.ttf) }` plus Noto Sans KR 400/500/700 faces
**Processing**: CSS @import in theme.css with system Korean font fallbacks if the venue network blocks it; no other external data is fetched — all questions, likes, and sessions are user-entered rows in the artifact database.

## Long-term data behavior
- **Refresh policy**: No external refresh. The client polls `getState` every 3 seconds and every write calls `ctx.invalidateQueries()`, so new questions and likes appear without a manual reload.
- **Growth**: One row per session, question/opinion, and like. Sessions accumulate across presentations; the newest open session is the default room.
- **Ordering**: Question list sorts by empathy count (default) or newest, toggleable in the UI; answered questions sink below open ones within the chosen sort.
- **Time semantics**: `created_at` instants rendered viewer-local as relative/absolute Korean time labels.

## Rejected approaches
- **Tried**: Generating a QR code of the page's own address inside the artifact.
  **Why rejected**: The shell owns sharing and the in-iframe address is an internal gateway URL, not the shareable link. Instead the presenter pastes the shell share link into the invite panel once; only that pasted link is QR-encoded, copied, and shown big.
- **Tried**: Seeding a starter session/question so the page is not empty.
  **Why rejected**: No real presentation data was supplied; the page starts empty and the presenter (owner) creates the first session from the UI.
