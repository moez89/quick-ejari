// Reports which cloud providers are configured, without exposing any secret.
// The browser uses this to label cloud models honestly instead of offering a
// model that will fail. Cheap to read, but it still needs a session: an
// anonymous caller should not learn which providers the owner has paid for.
import { requireApproved } from "./_lib/auth.mjs";

export default async function handler(req, res) {
  const user = await requireApproved(req, res);
  if (!user) return;
  res.status(200).json({
    gemini: Boolean(process.env.GEMINI_API_KEY),
    llamacloud: Boolean(process.env.LLAMA_CLOUD_API_KEY),
  });
}
