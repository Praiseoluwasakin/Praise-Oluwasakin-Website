import GoogleProvider from "next-auth/providers/google";
import { getServerSession } from "next-auth/next";

const normalizeEmail = (email) => email?.trim().toLowerCase();

export const authOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt" },
  callbacks: {
    async signIn({ user, account, profile }) {
      const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL);
      return Boolean(
        adminEmail &&
          account?.provider === "google" &&
          normalizeEmail(user?.email) === adminEmail &&
          profile?.email_verified === true,
      );
    },
  },
};

export async function requireAdmin(req, res, { mutation = false } = {}) {
  const session = await getServerSession(req, res, authOptions);
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL);

  if (!adminEmail || normalizeEmail(session?.user?.email) !== adminEmail) {
    res.status(401).json({
      ok: false,
      error: { code: "UNAUTHORIZED", message: "Admin authentication required." },
    });
    return false;
  }

  if (mutation) {
    let requestOrigin;
    let siteOrigin;

    try {
      requestOrigin = new URL(req.headers.origin || "").origin;
      siteOrigin = new URL(process.env.SITE_URL || "").origin;
    } catch {
      requestOrigin = "";
      siteOrigin = "";
    }

    if (!requestOrigin || requestOrigin !== siteOrigin) {
      res.status(403).json({
        ok: false,
        error: { code: "FORBIDDEN", message: "Request origin is not allowed." },
      });
      return false;
    }
  }

  return true;
}

export { normalizeEmail };
