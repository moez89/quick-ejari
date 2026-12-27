/**
 * Minimal local server for the api/ handlers, so auth flows can be exercised
 * over real HTTP without `vercel dev` (which serves a stub for the Vite bundle).
 * Development only. Not deployed.
 */
import { createServer } from "node:http";
import { readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";

const ROOT = path.resolve("api");
const PORT = Number(process.env.PORT ?? 4321);

async function collect(dir, prefix = "") {
  const routes = new Map();
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith("_")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const [key, value] of await collect(full, `${prefix}/${entry.name}`)) routes.set(key, value);
    } else if (entry.name.endsWith(".mjs")) {
      const name = entry.name.replace(/\.mjs$/, "");
      const route = name === "index" ? prefix || "/" : `${prefix}/${name}`;
      routes.set(`/api${route}`, full);
    }
  }
  return routes;
}

const routes = await collect(ROOT);

function decorate(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(data));
    return res;
  };
  res.send = (data) => res.end(data);
  return res;
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  req.query = Object.fromEntries(url.searchParams);
  decorate(res);
  const handlerPath = routes.get(url.pathname.replace(/\/$/, ""));
  if (!handlerPath) {
    res.status(404).json({ error: "no such endpoint", path: url.pathname });
    return;
  }
  try {
    const mod = await import(pathToFileURL(handlerPath).href);
    await mod.default(req, res);
  } catch (error) {
    res.status(500).json({ error: String(error?.message ?? error) });
  }
}).listen(PORT, () => console.log(`api harness on http://localhost:${PORT}`));
