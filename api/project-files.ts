import fs from "fs";
import path from "path";
import crypto from "crypto";
import { supabase } from "../src/services/supabase.js";

const ENV_ADMIN_EMAILS = (process.env.AUTHORIZED_ADMIN_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const AUTHORIZED_ADMIN_EMAILS = Array.from(
  new Set([
    "ndamulelomakushu63@gmail.com",
    "admin@creatorx.app",
    "ndamulelo@creatorx.app",
    ...ENV_ADMIN_EMAILS
  ])
);

function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const cleanEmail = email.trim().toLowerCase();
  return AUTHORIZED_ADMIN_EMAILS.includes(cleanEmail);
}

function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function isAuthorizedAdminRequest(req: any): Promise<boolean> {
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  const passcodeHeader = typeof req.headers?.["x-admin-passcode"] === "string"
    ? req.headers["x-admin-passcode"].trim()
    : "";

  if (configuredPasscode && passcodeHeader && timingSafeMatch(passcodeHeader, configuredPasscode)) {
    return true;
  }

  const authHeader = typeof req.headers?.authorization === "string" ? req.headers.authorization : "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    if (configuredPasscode && timingSafeMatch(token, configuredPasscode)) {
      return true;
    }
    if (token.length > 20) {
      try {
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (!error && user && isAuthorizedAdminEmail(user.email)) {
          return true;
        }
      } catch {
        // Ignore invalid token
      }
    }
  }

  return false;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  const authorized = await isAuthorizedAdminRequest(req);
  if (!authorized) {
    return res.status(403).json({
      error: "Access Denied. Administrator authorization required.",
      code: "FORBIDDEN_ADMIN_ONLY"
    });
  }

  try {
    const files: { path: string; content: string }[] = [];

    async function walk(dir: string) {
      const list = await fs.promises.readdir(dir);
      for (const file of list) {
        const fullPath = path.join(dir, file);
        const stat = await fs.promises.stat(fullPath);

        if (
          file === "node_modules" ||
          file === "dist" ||
          file === ".git" ||
          file === ".aistudio" ||
          file === "package-lock.json" ||
          file.startsWith(".env")
        ) {
          continue;
        }

        if (stat.isDirectory()) {
          await walk(fullPath);
        } else {
          try {
            const ext = path.extname(file).toLowerCase();
            const textExtensions = [".ts", ".tsx", ".js", ".jsx", ".json", ".md", ".css", ".rules", ".html"];

            if (textExtensions.includes(ext)) {
              const content = await fs.promises.readFile(fullPath, "utf-8");
              const relativePath = path.relative(process.cwd(), fullPath);
              files.push({
                path: relativePath,
                content
              });
            }
          } catch {
            // Skip unreadable files
          }
        }
      }
    }

    await walk(process.cwd());
    return res.status(200).json({ files });
  } catch (err: any) {
    console.error("Error collecting workspace files in Vercel API:", err);
    return res.status(500).json({ error: "Failed to collect files" });
  }
}
