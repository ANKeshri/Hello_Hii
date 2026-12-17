// The JSON body limit in server.js is 5mb. Base64 adds ~33%, so 3.5MB of image
// becomes ~4.7MB of body, leaving room for the rest of the payload.
export const MAX_IMAGE_SIZE_BYTES = 3.5 * 1024 * 1024;
export const IMAGE_TOO_LARGE_MESSAGE = "Image too large. Max size is 3.5MB.";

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
