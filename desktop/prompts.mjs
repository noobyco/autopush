export const MAX_VIDEOS = 20;

/**
 * The prompt of each video to make. Scripts have blank lines too, so the text
 * is one prompt unless the user asked for several videos.
 * @param {{ prompt: string, several?: boolean }} form
 */
export function promptsOf({ prompt, several }) {
  const parts = several === true ? prompt.split(/\n\s*\n/) : [prompt];
  return parts.map((part) => part.trim()).filter(Boolean);
}
