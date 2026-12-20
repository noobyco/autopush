import { createHash } from "node:crypto";

export function grokProfile(key, name) {
  const id = createHash("sha256").update(key).digest("hex");
  return { id, key, name: name.trim().slice(0, 48) || "Grok" };
}

export function profiles(saved, environment) {
  const grok =
    saved.grok ?? (saved.key ? [grokProfile(saved.key, "Personal")] : []);
  const youtube = saved.youtube ?? (saved.account ? [saved.account] : []);
  const env = environment?.trim();
  if (env && !grok.some((p) => p.key === env))
    grok.push({ ...grokProfile(env, "Environment"), external: true });
  return {
    grok,
    youtube,
    grokId: active(grok, saved.grokId),
    youtubeId: active(youtube, saved.youtubeId),
    cloud: saved.cloud,
    environmentId: saved.environmentId,
  };
}
function active(list, id) {
  return list.find((p) => p.id === id)?.id ?? list[0]?.id;
}
export function storedProfiles(accounts) {
  return { ...accounts, grok: accounts.grok.filter((p) => !p.external) };
}
export function summary(accounts) {
  return {
    grok: accounts.grok.map(({ id, name, key, external, expiresAt }) => ({
      id,
      name,
      suffix: key.length > 8 ? key.slice(-4) : "",
      external,
      expiresAt,
    })),
    youtube: accounts.youtube.map(({ id, name, expiresAt }) => ({
      id,
      name,
      expiresAt,
    })),
    grokId: accounts.grokId,
    youtubeId: accounts.youtubeId,
    cloud: accounts.cloud
      ? { email: accounts.cloud.email, name: accounts.cloud.name }
      : null,
  };
}
export function add(accounts, provider, profile) {
  const list = accounts[provider];
  const previous = list.find((p) => p.id === profile.id);
  if (previous && provider === "grok")
    throw Error(
      "That key is already connected. Select it from the Grok account list.",
    );
  return {
    ...accounts,
    [provider]: [
      ...list.filter((p) => p.id !== profile.id && !p.external),
      profile,
      ...list.filter((p) => p.external),
    ],
    [provider + "Id"]: profile.id,
  };
}
export function change(accounts, { provider, id }, remove, jobs) {
  if (!["grok", "youtube"].includes(provider))
    throw Error("Unknown provider.");
  const list = accounts[provider];
  const profile = list.find((p) => p.id === id);
  if (!profile) throw Error("Account unavailable.");
  const field = provider + "Id";
  if (!remove) return { ...accounts, [field]: id };
  if (profile.external)
    throw Error("Remove XAI_API_KEY from your environment to disconnect.");
  if (
    jobs.some(
      (j) =>
        ["Queued", "Generating", "Uploading"].includes(j.state) &&
        (provider === "grok" ? !j.local && j.grokId === id : j.channel === id),
    )
  )
    throw Error(
      "This account is in use. Finish or cancel its queued jobs first.",
    );
  const remaining = list.filter((p) => p.id !== id);
  return {
    ...accounts,
    [provider]: remaining,
    [field]: active(remaining, accounts[field]),
  };
}
export function jobAccounts(accounts, job) {
  accounts = prune(accounts);
  const grok = accounts.grok.find((p) => p.id === job.grokId);
  const youtube = accounts.youtube.find((p) => p.id === job.channel);
  if (!job.local && !grok)
    throw Error(
      "Reconnect the original Grok key for " +
        (job.grokName || "this job") +
        ".",
    );
  if (job.channel && !youtube)
    throw Error("Reconnect the YouTube channel " + job.channelName + ".");
  return { grok, youtube };
}

export function expiration(term, now = Date.now()) {
  if (term === "never") return null;
  if (term === "month") {
    const end = new Date(now);
    const day = end.getUTCDate();
    end.setUTCMonth(end.getUTCMonth() + 1, 1);
    const last = new Date(end);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    end.setUTCDate(Math.min(day, last.getUTCDate()));
    return end.getTime();
  }
  if (!["1", "3", "7", "14"].includes(term))
    throw Error("Select a sign-in duration.");
  return now + Number(term) * 86400000;
}
export function prune(accounts, now = Date.now()) {
  const valid = (p) => p.expiresAt == null || p.expiresAt > now;
  const grok = accounts.grok.filter(valid),
    youtube = accounts.youtube.filter(valid);
  if (
    grok.length === accounts.grok.length &&
    youtube.length === accounts.youtube.length
  )
    return accounts;
  return {
    ...accounts,
    grok,
    youtube,
    grokId: active(grok, accounts.grokId),
    youtubeId: active(youtube, accounts.youtubeId),
  };
}
