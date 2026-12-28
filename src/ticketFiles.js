export const types = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  txt: "text/plain",
  log: "text/plain",
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
};
export const maxSize = 4 * 1024 * 1024;
export function fileType(name) {
  const ext = name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
  if (
    name.length > 180 ||
    /[\\/\x00-\x1f"]/.test(name) ||
    !Object.hasOwn(types, ext)
  )
    return "";
  return types[ext];
}
