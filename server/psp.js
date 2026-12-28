// Route the original Mono deployment through the same Next.js gateway as PSP staff.
// Other installations and local test servers keep their configured origin.
export const gateway = "https://psp.bn99.io.vn";
export function pspOrigin(url) {
  const origin = new URL(url).origin;
  return origin === "https://mono-psp-api.onrender.com" && process.env.VERCEL
    ? gateway
    : origin;
}
