#!/usr/bin/env node

/**
 * GinBrowser Logo Generator
 *
 * Generates a modern, robust logo icon for the GinBrowser brand
 * using KIE AI API, then removes background via StylAI API.
 */

import { writeFile, readFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const OUTPUT_DIR = join(ROOT, "public", "images");

const log = (msg) => console.log(msg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── Load Env ───────────────────────────────────────────────
async function loadEnv() {
  for (const envFile of [".env", ".env.local"]) {
    try {
      const raw = await readFile(join(ROOT, envFile), "utf8");
      for (const line of raw.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq === -1) continue;
        const key = trimmed.slice(0, eq).trim();
        const val = trimmed.slice(eq + 1).trim();
        if (!process.env[key]) process.env[key] = val;
      }
    } catch {}
  }
}

// ─── KIE AI API ─────────────────────────────────────────────
const API = "https://api.kie.ai/api/v1/jobs";

async function createTask(payload) {
  const res = await fetch(`${API}/createTask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.KIE_AI_API_KEY}`,
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (json.code !== 200) throw new Error(`createTask failed: ${json.message}`);
  return json.data.taskId;
}

async function pollUntilDone(taskId, label, timeoutMs = 300_000) {
  const t0 = Date.now();
  let delay = 5_000;
  while (Date.now() - t0 < timeoutMs) {
    const res = await fetch(`${API}/recordInfo?taskId=${taskId}`, {
      headers: { Authorization: `Bearer ${process.env.KIE_AI_API_KEY}` },
    });
    const json = await res.json();
    const task = json.data;
    if (task.state === "success") {
      const urls = JSON.parse(task.resultJson).resultUrls;
      log(`  [done] ${label}`);
      return urls[0];
    }
    if (task.state === "fail") throw new Error(`${label} failed: ${task.failMsg}`);
    const elapsed = Math.round((Date.now() - t0) / 1000);
    log(`  [${task.state}] ${label} (${elapsed}s)`);
    await sleep(delay);
    delay = Math.min(Math.round(delay * 1.5), 30_000);
  }
  throw new Error(`Timeout: ${label}`);
}

// ─── StylAI Remove Background ───────────────────────────────
async function removeBackground(inputPath, outputPath) {
  log("\n--- Removing background ---\n");
  const fileData = await readFile(inputPath);
  const formData = new FormData();
  formData.append("file", new Blob([fileData], { type: "image/png" }), "logo.png");
  formData.append("cropToForeground", "false");
  formData.append("outputFormat", "png");

  const res = await fetch("https://api.styai.app/api/v1/media/remove-background", {
    method: "POST",
    headers: {
      "X-API-Key": "pat_lJ8bAVjHn2_moLH1zxdTm9NnU8rvUcw8HyiQtuHg",
    },
    body: formData,
  });

  const json = await res.json();
  if (!json.sucess && !json.success) {
    throw new Error(`Remove background failed: ${JSON.stringify(json)}`);
  }

  const buf = Buffer.from(json.buffer, "base64");
  await writeFile(outputPath, buf);
  log(`  [saved] ${outputPath.replace(ROOT + "/", "")}`);
}

// ─── Main ───────────────────────────────────────────────────
async function main() {
  await loadEnv();
  if (!process.env.KIE_AI_API_KEY) {
    console.error("Error: KIE_AI_API_KEY not found.");
    process.exit(1);
  }

  if (!existsSync(OUTPUT_DIR)) await mkdir(OUTPUT_DIR, { recursive: true });

  console.log("\n========================================");
  console.log("  GinBrowser Logo Generator");
  console.log("========================================\n");

  // Step 1: Generate logo icon
  log("--- Step 1: Generating logo ---\n");

  const logoPrompt = [
    "A single premium app icon logo mark on a pure white background.",
    "The icon is a bold, modern geometric shield shape with an integrated abstract eye symbol in the center,",
    "representing privacy, protection, and stealth browsing.",
    "The shield has clean beveled edges with a polished metallic emerald green surface.",
    "Color: vivid emerald green (#10B981) with subtle dark teal (#0D9488) depth shadows",
    "and bright cyan (#06B6D4) specular highlights on the top-left edge.",
    "The eye element inside the shield is stylized as a geometric minimal outline,",
    "with a small circular pupil that has a subtle glow effect.",
    "The overall shape is compact and symmetrical, suitable for a small app icon at 64x64px.",
    "3D isometric perspective with soft ambient occlusion shadows beneath the icon.",
    "Ultra-clean vector-quality render with perfectly crisp anti-aliased edges.",
    "Professional Silicon Valley tech startup aesthetic.",
    "ABSOLUTELY NO TEXT. NO LETTERS. NO TYPOGRAPHY. NO WORDS. NO WATERMARKS.",
    "No people, no hands, no complex backgrounds.",
    "Single centered icon mark only on solid white (#FFFFFF) background.",
    "Quality reference: Apple app icon, Figma logo, Discord logo quality level.",
  ].join(" ");

  const taskId = await createTask({
    model: "nano-banana-pro",
    input: {
      prompt: logoPrompt,
      aspect_ratio: "1:1",
      resolution: "1K",
      output_format: "png",
    },
  });

  log(`  [queued] logo  taskId=${taskId}`);
  const logoUrl = await pollUntilDone(taskId, "logo");

  // Download the raw logo
  const rawLogoPath = join(OUTPUT_DIR, "logo-raw.png");
  const res = await fetch(logoUrl);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(rawLogoPath, buf);
  log(`  [saved] public/images/logo-raw.png`);

  // Step 2: Remove background
  const finalLogoPath = join(OUTPUT_DIR, "logo.png");
  await removeBackground(rawLogoPath, finalLogoPath);

  // Step 3: Create small version using sips
  log("\n--- Step 3: Creating small version ---\n");
  const { execSync } = await import("child_process");
  const smPath = join(OUTPUT_DIR, "logo-sm.png");
  try {
    execSync(`sips -z 256 256 "${finalLogoPath}" --out "${smPath}"`, { stdio: "pipe" });
    log(`  [saved] public/images/logo-sm.png (256x256)`);
  } catch (e) {
    log(`  [warn] sips resize failed, copying full size: ${e.message}`);
    const { copyFile } = await import("fs/promises");
    await copyFile(finalLogoPath, smPath);
  }

  console.log("\n========================================");
  console.log("  Logo generated successfully!");
  console.log("  - public/images/logo-raw.png (original)");
  console.log("  - public/images/logo.png (transparent bg)");
  console.log("  - public/images/logo-sm.png (256x256)");
  console.log("========================================\n");
}

main().catch((err) => {
  console.error(`\nFatal: ${err.message}`);
  process.exit(1);
});
