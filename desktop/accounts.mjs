import { createHash } from "node:crypto";

export function grokProfile(key, name) {
  const id = createHash("sha256").update(key).digest("hex");
  return { id, key, name: name.trim().slice(0, 48) || "Grok" };
}
export function apiProfile(key, provider, name = provider) {
  const value = String(key || '').trim();
  if (!value || /\s/.test(value)) throw Error(`Enter a valid ${provider} API key.`);
  const id = createHash('sha256').update(provider + ':' + value).digest('hex');
  return { id, key: value, name: name.trim().slice(0, 48) || provider };
}

export function profiles(saved, environment) {
  const grok =
    saved.grok ?? (saved.key ? [grokProfile(saved.key, "Personal")] : []);
  const youtube = saved.youtube ?? (saved.account ? [saved.account] : []);
  const synthesia = saved.synthesia ?? [];
  const ltx = saved.ltx ?? [];
  const env = environment?.trim();
  if (env && !grok.some((p) => p.key === env))
    grok.push({ ...grokProfile(env, "Environment"), external: true });
  return {
    grok,
    youtube,
    grokId: active(grok, saved.grokId),
    youtubeId: active(youtube, saved.youtubeId),
    synthesia, ltx,
    synthesiaId: active(synthesia, saved.synthesiaId),
    ltxId: active(ltx, saved.ltxId),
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
    synthesia: accounts.synthesia.map(({ id, name, expiresAt }) => ({ id, name, expiresAt })),
    ltx: accounts.ltx.map(({ id, name, expiresAt }) => ({ id, name, expiresAt })),
    grokId: accounts.grokId,
    youtubeId: accounts.youtubeId,
    synthesiaId: accounts.synthesiaId,
    ltxId: accounts.ltxId,
    cloud: accounts.cloud
      ? { email: accounts.cloud.email, name: accounts.cloud.name, photo: accounts.cloud.photo }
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
  if (!["grok", "youtube", "synthesia", "ltx"].includes(provider))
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
        (provider === "grok" ? !j.local && j.grokId === id : provider === "youtube" ? j.channel === id : !j.local && j.providerId === id),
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
  const provider = job.provider || "grok";
  const list = accounts[provider] || [];
  const selected = list.find((p) => p.id === (job.providerId || job.grokId));
  const grok = provider === "grok" ? selected : undefined;
  const youtube = accounts.youtube.find((p) => p.id === job.channel);
  if (!job.local && !selected)
    throw Error(
      "Reconnect the original " + (provider === "grok" ? "Grok" : provider) + " key for " +
        (job.grokName || "this job") +
        ".",
    );
  if (job.channel && !youtube)
    throw Error("Reconnect the YouTube channel " + job.channelName + ".");
  return { grok, provider: selected, youtube };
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
    youtube = accounts.youtube.filter(valid),
    synthesia = (accounts.synthesia || []).filter(valid),
    ltx = (accounts.ltx || []).filter(valid);
  if (
    grok.length === accounts.grok.length &&
    youtube.length === accounts.youtube.length &&
    synthesia.length === (accounts.synthesia || []).length &&
    ltx.length === (accounts.ltx || []).length
  )
    return accounts;
  return {
    ...accounts,
    grok,
    youtube,
    synthesia,
    ltx,
    grokId: active(grok, accounts.grokId),
    youtubeId: active(youtube, accounts.youtubeId),
    synthesiaId: active(synthesia, accounts.synthesiaId),
    ltxId: active(ltx, accounts.ltxId),
  };
}
