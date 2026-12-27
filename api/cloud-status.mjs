// Reports which cloud providers are configured, without exposing any secret.
// The browser uses this to label cloud models honestly instead of offering a
// model that will fail. Cheap to read, but it still needs a session: an
// anonymous caller should not learn which providers the owner has paid for.
import { requireApproved } from "./_lib/auth.mjs";

// Accept both spellings: LlamaIndex's SDK documents LLAMA_CLOUD_API_KEY, while
// older Vercel projects in this account store LLAMACLOUD_API_KEY. A mismatch
// here would silently disable the route, which is the worst kind of failure.
const llamaKey = () => process.env.LLAMA_CLOUD_API_KEY ?? process.env.LLAMACLOUD_API_KEY;

export default async function handler(req, res) {
  const user = await requireApproved(req, res);
  if (!user) return;
  res.status(200).json({
    gemini: Boolean(process.env.GEMINI_API_KEY),
    llamacloud: Boolean(llamaKey()),
  });
}
