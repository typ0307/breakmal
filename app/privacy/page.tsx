import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "개인정보 안내 — 말뽀 BREAKMAL" };

export default function PrivacyPage() {
  return (
    <div className="wrap">
      <header className="hero">
        <div className="en">BREAKMAL</div>
        <h1>개인정보 안내</h1>
      </header>
      <div className="card">
        <h2>수집 항목</h2>
        <p>
          구글 로그인 시 계정 식별자(sub)만 사용합니다. 이름·이메일·프로필 사진은
          수집·저장하지 않으며, 로그인 권한 범위도 식별 확인(openid)만 요청합니다.
        </p>
        <h2>이용 목적</h2>
        <p>
          학습기록(퀴즈 시도, 오답, 내 기록, 글쓰기, 복습 일정)을 사용자별로 분리해
          저장하고, 다른 기기에서도 이어서 볼 수 있게 하기 위해서만 사용합니다.
          학습 콘텐츠와 퀴즈는 로그인 없이 이용할 수 있습니다.
        </p>
        <h2>AI 질문 기능</h2>
        <p>
          “AI에게 왜 틀렸는지 묻기”를 사용하면 문제·고른 답·질문 내용이 답변 생성을
          위해 외부 AI 서비스(OpenRouter)로 전송됩니다. 이름·이메일 등 개인정보는
          전송하지 않으며, 질문 내용은 본인 기록으로 저장하지 않습니다.
        </p>
        <h2>보관과 삭제</h2>
        <p>
          기록은 Neon Postgres에 보관됩니다. 내 기록 탭의 “내 데이터 전체 삭제”를
          누르면 서버에 저장된 본인 기록이 모두 삭제됩니다. 브라우저에만 임시
          저장된 기록은 브라우저 저장소를 지우면 삭제됩니다.
        </p>
        <p><Link href="/">← 말뽀로 돌아가기</Link></p>
      </div>
    </div>
  );
}
