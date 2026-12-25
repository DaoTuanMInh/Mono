import { createClient } from "@supabase/supabase-js";
import { randomInt, randomUUID } from "node:crypto";
const pending = new Map(),
  sessions = new Map();
export async function login(req, res, send, demo) {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  const local =
    demo &&
    !url &&
    !key &&
    !process.env.VERCEL &&
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
  if (!local && !(key && url)) {
    send(503, { error: "Chưa cấu hình đăng nhập Supabase." });
    return;
  }
  const auth = local
    ? null
    : createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }).auth;
  const cookie = req.headers.cookie?.match(
    /(?:^|; *)mono_session=([^;]+)/,
  )?.[1];
  const setCookie = (token, seconds) =>
    res.setHeader(
      "Set-Cookie",
      "mono_session=" +
        token +
        "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
        seconds +
        (process.env.VERCEL || req.headers["x-forwarded-proto"] === "https"
          ? "; Secure"
          : ""),
    );
  const { action, email: raw, code } = req.body || {};
  if (req.method === "POST" && action === "logout") {
    sessions.delete(cookie);
    setCookie("", 0);
    send(200, { ok: true });
    return;
  }
  if (req.method === "POST" && ["otp", "verify"].includes(action)) {
    const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    if (email.length > 200 || !/^\S+@[^@\s]+\.[^@\s]+$/.test(email)) {
      send(400, { error: "Email chưa hợp lệ." });
      return;
    }
    if (action === "otp") {
      if (local) {
        const demoCode = String(randomInt(100000, 1000000));
        pending.set(email, { demoCode, expires: Date.now() + 300000 });
        send(200, { demoCode });
      } else {
        const { error } = await auth.signInWithOtp({ email });
        if (error)
          send(429, {
            error: "Không gửi được mã. Vui lòng kiểm tra email và thử lại sau.",
          });
        else send(200, { ok: true });
      }
      return;
    }
    let token,
      seconds = 3600;
    if (local) {
      const entry = pending.get(email);
      if (entry && entry.expires > Date.now() && entry.demoCode === code) {
        pending.delete(email);
        token = randomUUID();
        sessions.set(token, {
          email,
          id: email,
          expires: Date.now() + seconds * 1000,
        });
      }
    } else if (typeof code === "string" && /^\d{6,10}$/.test(code)) {
      const { data } = await auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });
      token = data.session?.access_token;
      seconds = data.session?.expires_in || 3600;
    }
    if (!token) {
      send(401, { error: "Mã không đúng hoặc đã hết hạn." });
      return;
    }
    setCookie(token, seconds);
    send(200, { ok: true });
    return;
  }
  let account;
  if (cookie) {
    if (local) {
      const session = sessions.get(cookie);
      if (session?.expires > Date.now()) account = session;
      else sessions.delete(cookie);
    } else {
      const { data } = await auth.getUser(cookie);
      if (data.user?.email_confirmed_at) account = data.user;
    }
  }
  if (req.method === "GET") {
    send(200, { demo, local, email: account?.email || null });
    return;
  }
  if (!account?.email) {
    send(401, { error: "Vui lòng đăng nhập để tiếp tục." });
    return;
  }
  return account;
}
