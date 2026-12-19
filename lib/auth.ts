import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

/**
 * 구글 로그인만 연동하는 다중 사용자 인증.
 * 개인정보 최소 수집: Google 계정 식별자(sub)만 owner 키로 사용하고
 * 이름·이메일·프로필 사진은 DB에 저장하지 않습니다. scope도 openid만 요청합니다.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      authorization: { params: { scope: "openid" } },
      profile(profile) {
        return { id: profile.sub };
      },
    }),
  ],
  callbacks: {
    jwt({ token, account, profile }) {
      const sub = (profile as { sub?: string } | undefined)?.sub ?? account?.providerAccountId;
      if (sub) token.sub = sub;
      // 이름·이메일·사진은 세션에 담지 않음
      delete token.name;
      delete token.email;
      delete token.picture;
      return token;
    },
    session({ session, token }) {
      session.user = { id: token.sub ?? "" } as typeof session.user;
      return session;
    },
  },
});

/** 로그인한 사용자의 owner_id (Google sub), 비로그인이면 null */
export async function currentOwnerId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id || null;
}

export function googleConfigured(): boolean {
  return Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET && process.env.AUTH_SECRET);
}
