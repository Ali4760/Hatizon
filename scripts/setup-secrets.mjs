import { execFileSync } from "node:child_process";
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const project = "hatizon-38a30";

function setSecret(name, value) {
  console.log(`\nSaving secret ${name}...`);
  execFileSync(
    "firebase",
    ["apphosting:secrets:set", name, "--project", project, "--force", "--data-file", "-"],
    { input: value, shell: true, stdio: ["pipe", "inherit", "inherit"] },
  );
}

async function main() {
  const rl = createInterface({ input, output });
  try {
    const githubToken = (await rl.question("Paste your GitHub token (for Hatizon-images): ")).trim();
    if (!githubToken) throw new Error("GitHub token is required.");

    const adminEmail = (await rl.question("Enter admin email for /manage: ")).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) throw new Error("Enter a valid admin email.");

    const adminPassword = await rl.question("Choose an admin password (min 8 chars): ");
    if (adminPassword.length < 8) throw new Error("Use at least 8 characters for the admin password.");

    const salt = randomBytes(16).toString("hex");
    const passwordHash = `scrypt:${salt}:${scryptSync(adminPassword, Buffer.from(salt, "hex"), 64).toString("hex")}`;
    const sessionSecret = randomBytes(32).toString("hex");
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    const totpSecret = Array.from(randomBytes(32), (byte) => alphabet[byte % 32]).join("");

    setSecret("GITHUB_TOKEN", githubToken);
    setSecret("HAZITON_ADMIN_EMAIL", adminEmail);
    setSecret("HAZITON_ADMIN_PASSWORD_HASH", passwordHash);
    setSecret("HAZITON_SESSION_SECRET", sessionSecret);
    setSecret("HAZITON_ADMIN_TOTP_SECRET", totpSecret);

    console.log("\nAll 5 Firebase secrets are saved.");
    console.log("Add this 2FA key to Google Authenticator or Authy (Base32) for /manage login:");
    console.log(`\n  ${totpSecret}\n`);
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
