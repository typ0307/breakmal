# 말뽀 BREAKMAL

살면서 헷갈리는 맞춤법·띄어쓰기와, 대화할 때 떠오르지 않는 어휘·문장 구사력을
매일 조금씩 훈련하는 개인 한글 학습사이트입니다. breakeip와 시리즈입니다.

## 기능

- 하단 내비: 오늘 · 헷갈림 · 어휘 · 내 기록
- 오늘: 맞춤법 5 + 어휘 5 혼합 퀴즈, 복습 예정(1/3/7일 간격) 반영, 짧은 글쓰기 1개
- 헷갈림: 단어쌍·띄어쓰기·어미·조사·자주 틀리는 표기, 검색, 구별 공식과 예문
- 어휘: 바꿔 말하기, 상황별 표현, 단어 호응, 떠올리기 퀴즈, 짧은 글쓰기 훈련
- 내 기록: 막힌 표현·좋은 문장 수집, 오답노트, 글쓰기 기록, 카테고리별 약점 통계,
  구역별 진행도
- 인증: 구글 로그인만 연동(Auth.js). 누구나 로그인해 각자 기록을 분리해 사용
- 개인정보 최소 수집: Google 계정 식별자(sub)만 owner 키로 사용, 이름·이메일·
  프로필 사진은 DB에 저장하지 않음 (scope: openid만)
- 학습 콘텐츠와 퀴즈는 비로그인 공개, 개인 기록은 DB(Neon Postgres)에 저장하며
  미연결·미로그인 시 localStorage 폴백, 로그인 후 병합
- 내 데이터 전체 삭제와 개인정보 안내 페이지(`/privacy`) 포함

## 로컬 실행

```bash
npm install
npm run dev
```

데이터 검증: `npm run validate` / 타입체크: `npm run typecheck` / 빌드: `npm run build`

## 배포 (Vercel Hobby + Neon Free, 무료만)

1. GitHub 레포 `typ0307/breakmal`를 Vercel에 import해 배포합니다.
2. Vercel 프로젝트 → Storage/Marketplace에서 **Neon**을 연결하고 **Free** 플랜을
   선택합니다. `DATABASE_URL` 환경변수가 자동 주입됩니다.
3. Google Cloud Console에서 OAuth 클라이언트를 만듭니다.
   - APIs & Services → Credentials → Create Credentials → OAuth client ID
   - Application type: Web application
   - Authorized redirect URIs에 아래 두 개를 등록합니다.
     - `https://breakmal.vercel.app/api/auth/callback/google`
     - `http://localhost:3000/api/auth/callback/google`
   - 발급된 Client ID/Secret을 아래 환경변수에 넣습니다. (실제 배포 주소가 다르면
     그 주소 기준으로 리디렉션 URI를 등록하세요.)
4. 환경변수를 설정합니다 (`.env.example` 참고).
   - `DATABASE_URL`: Neon 연결 시 자동 주입
   - `AUTH_SECRET`: 긴 무작위 문자열 (세션 서명용)
   - `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`: 위에서 발급한 값
5. 재배포하면 테이블이 최초 접속 시 자동 생성됩니다 (`db/schema.sql` 수동 적용도 가능).

유료 플랜 업그레이드나 도메인 구매는 하지 않습니다.
