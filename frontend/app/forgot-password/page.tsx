import { connection } from "next/server";
import { passwordResetEnabled } from "../../lib/auth";
import AuthForm from "../login/auth-form";

export const runtime = "nodejs";

export default async function ForgotPasswordPage() {
  await connection();
  return <AuthForm mode="forgot" resetEnabled={passwordResetEnabled} />;
}
