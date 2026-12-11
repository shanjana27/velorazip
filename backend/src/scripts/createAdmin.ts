import "dotenv/config";
import { connectDB, disconnectDB } from "../config/db";
import { User } from "../models/User";

async function main(): Promise<void> {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!name || !email || !password || password.length < 12) {
    throw new Error("Set ADMIN_NAME, ADMIN_EMAIL, and an ADMIN_PASSWORD of at least 12 characters.");
  }

  await connectDB();
  if (await User.exists({ email })) {
    throw new Error("An account already uses ADMIN_EMAIL; this command does not promote existing accounts.");
  }
  const user = await User.create({ name, email, password, role: "admin" });
  console.info(`Administrator provisioned: ${user.email}`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Administrator provisioning failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
