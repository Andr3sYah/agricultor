// Loaded only in the local E2E Next.js child process.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "api.cloudinary.com") return originalFetch(input, init);
  const data = init?.body;
  if (url.pathname !== "/v1_1/e2e-cloud/image/upload" || !data?.get("signature") ||
      !data.get("file")?.size || data.get("api_key") !== "123456") {
    return new Response(null, { status: 400 });
  }
  return Response.json({
    secure_url: `https://res.cloudinary.com/e2e-cloud/image/upload/v1/${data.get("folder")}/${data.get("public_id")}.webp`,
  });
};
