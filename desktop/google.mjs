export function desktopClient(env) {
  const client_id = env.AUTOPUSH_GOOGLE_CLIENT_ID?.trim();
  const client_secret = env.AUTOPUSH_GOOGLE_CLIENT_SECRET?.trim();
  if (!client_id && !client_secret) return undefined;
  if (
    !/^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$/.test(client_id) ||
    !client_secret
  )
    throw Error("Provide both AutoPush Desktop OAuth client values.");
  return { client_id, client_secret };
}
