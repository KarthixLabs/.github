// Finds dead links, old addresses, and files that don't belong here.
// The same file is in every public repository of KarthiX Labs.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const all = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const files = all.filter((file) => /\.(md|yml)$/.test(file));
const problems = all.filter((file) => /(^|\/)(\.DS_Store|Thumbs\.db|\.env(\..*)?)$|\.(pem|key|age)$/.test(file)).map((file) => `${file} doesn't belong here`);
const pages = new Map();

for (const file of files) {
  const text = readFileSync(file, "utf8");
  if (/github\.com\/karthix-labs\//i.test(text)) problems.push(`${file}: the address is github.com/KarthixLabs, without a dash`);
  if (text.includes("[CHECK")) problems.push(`${file}: something is still marked with CHECK`);
  for (const [address] of text.matchAll(/https:\/\/[\w-]+\.(?:vercel|web)\.app[\w./-]*/g)) {
    const page = address.replace(/[.,]+$/, "");
    // The door for AI apps is no page.
    if (!/\/mcp$/.test(page)) pages.set(page, file);
  }
  if (!file.endsWith(".md")) continue;
  for (const [, a, b] of text.matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href)="([^"]+)"/g)) {
    const link = a ?? b;
    if (/^(https?:|mailto:|#)/.test(link)) continue;
    if (!existsSync(join(dirname(file), link.split("#")[0]))) problems.push(`${file}: ${link} doesn't exist`);
  }
}
await Promise.all([...pages].map(async ([page, file]) => {
  const answer = await fetch(page, { signal: AbortSignal.timeout(30_000) }).catch(() => undefined);
  if (!answer?.ok) problems.push(`${file}: ${page} answers ${answer?.status ?? "nothing"}`);
}));

console.log(problems.join("\n") || `${files.length} files and ${pages.size} pages are fine.`);
process.exitCode = problems.length ? 1 : 0;
