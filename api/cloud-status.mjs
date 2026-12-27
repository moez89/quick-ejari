// Reports which cloud providers are configured, without exposing any secret.
// The browser uses this to label cloud models honestly instead of offering a
// model that will fail.
export default function handler(_req, res) {
  res.status(200).json({
    gemini: Boolean(process.env.GEMINI_API_KEY),
    llamacloud: Boolean(process.env.LLAMA_CLOUD_API_KEY),
  });
}
