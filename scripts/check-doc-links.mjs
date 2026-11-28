import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Offline file-target checks for documentation; remote availability and anchors are not checked.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
async function markdownFiles(folder) {
  const files = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = resolve(folder, entry.name);
    if (entry.isDirectory()) files.push(...await markdownFiles(path));
    else if (entry.name.endsWith(".md")) files.push(path);
  }
  return files;
}
const files = await markdownFiles(resolve(root, "docs"));
for (const entry of await readdir(root, { withFileTypes: true }))
  if (entry.isFile() && entry.name.endsWith(".md")) files.push(resolve(root, entry.name));
const failures = [];
let checked = 0;
for (const file of files) {
  const source = (await readFile(file, "utf8"))
    .replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*$/gm, "")
    .replace(/^~~~[^\n]*\n[\s\S]*?^~~~[^\n]*$/gm, "")
    .replace(/`[^`\n]*`/g, "");
  const urls = [
    ...Array.from(source.matchAll(/!?\[[^\]\n]*\]\(\s*(<[^>]+>|[^\s)]+)(?:[^\n)]*)\)/g), m => m[1]),
    ...Array.from(source.matchAll(/^\s*\[[^\]\n]+\]:\s*(<[^>]+>|\S+)/gm), m => m[1]),
  ];
  for (let url of urls) {
    url = url.replace(/^<|>$/g, "");
    const github = url.match(/^https:\/\/github\.com\/yusger\/GarminFaceCreator\/(?:blob|tree)\/main\/([^?#]+)/);
    let target;
    if (github) target = resolve(root, decodeURIComponent(github[1]));
    else {
      if (/^[a-zA-Z][\w+.-]*:/.test(url) || url.startsWith("#") || url.startsWith("/")) continue;
      const local = url.split(/[?#]/)[0];
      if (!local) continue;
      target = resolve(dirname(file), decodeURIComponent(local));
    }
    checked++;
    try { await stat(target); }
    catch { failures.push(`${relative(root, file).replaceAll("\\", "/")}: ${url}`); }
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  console.error(`Missing ${failures.length} of ${checked} documentation targets.`);
  process.exitCode = 1;
} else console.log(`Documentation links: ${checked} file targets in ${files.length} Markdown files passed.`);
