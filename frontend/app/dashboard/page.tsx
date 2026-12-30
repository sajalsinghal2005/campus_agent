import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "../../lib/auth";
import SignOutButton from "./sign-out-button";
import styles from "./dashboard.module.css";

export const runtime = "nodejs";

export default async function DashboardPage() {
  // The server must validate the session before rendering private content.
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <strong>resolve.</strong>
        <SignOutButton />
      </header>
      <section className={styles.card}>
        <h1>Welcome, {session.user.name}.</h1>
        <p>{session.user.email}</p>
        <p>You are signed in. Your customer support dashboard can be built here next.</p>
      </section>
    </main>
  );
}
