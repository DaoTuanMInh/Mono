// Only PSP's private network resolves the Docker service name.
export const gateway = "https://psp.bn99.io.vn";
export function pspOrigin(url) {
  const origin = new URL(url).origin;
  return origin === "http://backend:8080" && process.env.VERCEL === "1"
    ? gateway
    : origin;
}
