export const MAX_IMAGE_SIZE_BYTES = 50 * 1024 * 1024;

// cloudinary.uploader.upload() also accepts remote URLs and local file paths,
// so only allow inline image data URIs from clients.
export const isImageDataUri = (value) =>
  typeof value === "string" && value.startsWith("data:image/");

const getBase64Payload = (dataUri = "") => {
  if (typeof dataUri !== "string") return "";
  const commaIndex = dataUri.indexOf(",");
  return commaIndex === -1 ? dataUri : dataUri.slice(commaIndex + 1);
};

export const getBase64SizeInBytes = (dataUri) => {
  const base64 = getBase64Payload(dataUri).replace(/\s/g, "");
  if (!base64) return 0;

  const paddingMatch = base64.match(/=+$/);
  const padding = paddingMatch ? paddingMatch[0].length : 0;

  return Math.floor((base64.length * 3) / 4) - padding;
};
