"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authClient } from "../../lib/auth-client";
import styles from "./login.module.css";

type Mode = "login" | "register" | "forgot" | "reset";

type Props = {
  mode: Mode;
  resetEnabled?: boolean;
  token?: string;
};

const copy = {
  login: { title: "Welcome back", subtitle: "Sign in to your support account.", button: "Sign in" },
  register: { title: "Create an account", subtitle: "Get started with Resolve.", button: "Create account" },
  forgot: { title: "Forgot password?", subtitle: "Request a password reset by email.", button: "Send reset link" },
  reset: { title: "Reset password", subtitle: "Choose a new password for your account.", button: "Reset password" },
};

export default function AuthForm({ mode, resetEnabled = false, token }: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const { title, subtitle, button } = copy[mode];
  const needsPassword = mode !== "forgot";
  const unavailable = (mode === "forgot" && !resetEnabled) ||
    (mode === "reset" && !token);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || unavailable || done) return;
    const fields = new FormData(e.currentTarget);
    const email = String(fields.get("email") || "").trim();
    const password = String(fields.get("password") || "");
    const name = String(fields.get("name") || "").trim();
    setPending(true);
    setNotice("");
    setError("");

    try {
      if (mode === "login") {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          setError(result.error.status === 429
            ? "Too many attempts. Please wait and try again."
            : "Sign-in failed. Check your email and password.");
          return;
        }
        window.location.assign("/dashboard");
      } else if (mode === "register") {
        if (!name) {
          setError("Enter your name.");
          return;
        }
        const result = await authClient.signUp.email({ name, email, password });
        if (result.error) {
          setError("Could not create the account. Check the details or try signing in.");
          return;
        }
        window.location.assign("/dashboard");
      } else if (mode === "forgot") {
        const result = await authClient.requestPasswordReset({
          email,
          redirectTo: window.location.origin + "/reset-password",
        });
        if (result.error) {
          setError("Unable to process the request. Please try again later.");
          return;
        }
        setNotice("If the account exists, a password reset link will be sent.");
        setDone(true);
      } else {
        if (!token) {
          setError("This reset link is missing or invalid.");
          return;
        }
        const result = await authClient.resetPassword({ newPassword: password, token });
        if (result.error) {
          setError("Unable to reset password. Request a fresh link if this one has expired.");
          return;
        }
        setNotice("Your password has been changed. You can now sign in.");
        setDone(true);
      }
    } catch {
      setError("The server could not be reached. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.wave} aria-hidden="true" />
      <div className={styles.layout}>
        <header className={styles.logo}>resolve.</header>
        <section className={styles.brand}>
          <h2>Support,<br />simplified.</h2>
          <p>From first question to final resolution.</p>
        </section>

        <section className={styles.card} aria-labelledby="auth-title">
          <h1 id="auth-title">{title}</h1>
          <p className={styles.subtitle}>{subtitle}</p>

          <form className={styles.form} onSubmit={handleSubmit}>
            {unavailable ? (
              <p className={styles.notice} role="status">
                {mode === "forgot"
                  ? "Password reset email is not configured yet."
                  : "This password reset link is invalid or expired."}
              </p>
            ) : !done && (
              <>
                {mode === "register" && (
                  <div className={styles.field}>
                    <label htmlFor="name">Name</label>
                    <input id="name" name="name" placeholder="Your name"
                      autoComplete="name" maxLength={100} required />
                  </div>
                )}

                {mode !== "reset" && (
                  <div className={styles.field}>
                    <label htmlFor="email">Email</label>
                    <input id="email" name="email" type="email"
                      placeholder="you@example.com" autoComplete="email" required />
                  </div>
                )}

                {needsPassword && (
                  <div className={styles.field}>
                    <div className={styles.labelRow}>
                      <label htmlFor="password">
                        {mode === "reset" ? "New password" : "Password"}
                      </label>
                      {mode === "login" && (
                        <Link href="/forgot-password" className={styles.textButton}>
                          Forgot password?
                        </Link>
                      )}
                    </div>
                    <div className={styles.passwordWrap}>
                      <input id="password" name="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Enter your password"
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                        minLength={mode === "login" ? undefined : 8} maxLength={128} required />
                      <button type="button" className={styles.eye}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword(!showPassword)}>
                        <svg width="23" height="23" viewBox="0 0 24 24"
                          fill="none" stroke="currentColor" strokeWidth="1.7"
                          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="3" />
                          {showPassword && <path d="m3 3 18 18" />}
                        </svg>
                      </button>
                    </div>
                    {mode !== "login" && <small>Use at least 8 characters.</small>}
                  </div>
                )}

                <button type="submit" className={styles.signIn} disabled={pending}
                  style={pending ? { opacity: 0.6, cursor: "wait" } : undefined}>
                  {pending ? "Please wait…" : button}
                </button>
              </>
            )}

            {error && <p className={styles.notice} role="alert">{error}</p>}
            {notice && <p className={styles.notice} role="status">{notice}</p>}
            <p className={styles.register}>
              {mode === "login" ? (
                <>New here?{" "}
                  <Link href="/register" className={styles.textButton}>Create an account</Link>
                </>
              ) : (
                <Link href="/login" className={styles.textButton}>Back to sign in</Link>
              )}
            </p>
          </form>
        </section>
      </div>
    </main>
  );
}
