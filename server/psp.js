export function ticketsEndpoint(baseUrl) {
  const url = new URL(baseUrl);
  // Older local configurations specify only the origin.
  const prefix = url.pathname.replace(/\/+$/, "") || "/api/v1";
  return new URL(url.origin + prefix + "/external/tickets");
}
