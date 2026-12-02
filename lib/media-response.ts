const ALLOWED_MEDIA_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

type PrivateObjectBody = {
  transformToWebStream?: () => ReadableStream;
  transformToByteArray: () => Promise<Uint8Array>;
};

export function isAllowedMediaType(contentType: string): boolean {
  return ALLOWED_MEDIA_MIME.has(contentType);
}

export function isR2NotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    err.name === "NoSuchKey" ||
    err.Code === "NoSuchKey" ||
    err.name === "NotFound" ||
    err.$metadata?.httpStatusCode === 404
  );
}

export async function buildMediaResponse(
  body: PrivateObjectBody,
  contentType: string,
): Promise<Response> {
  const payload =
    typeof body.transformToWebStream === "function"
      ? body.transformToWebStream()
      : new Uint8Array(await body.transformToByteArray());
  return new Response(payload, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
