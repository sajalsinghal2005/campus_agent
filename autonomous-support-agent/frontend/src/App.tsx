import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Headphones,
  LogOut,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:4000";
type Message = {
  id: number;
  type: "user" | "agent";
  text: string;
};


function App() {

  const [customerId, setCustomerId] = useState("");
  const [password, setPassword] = useState("");

  const [loggedIn, setLoggedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [supportLoading, setSupportLoading] = useState(false);
  const supportRequestInFlight = useRef(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [messages, setMessages] = useState<Message[]>([]);

  const [workflowStatus, setWorkflowStatus] = useState<
    "idle" | "processing" | "completed"
  >("idle");
const [resolutionData, setResolutionData] = useState<{
  action: string;
  execution: string;
} | null>(null);

  const agents = [
    "Intake Agent",
    "Classification Agent",
    "Investigation Agent",
    "Policy Agent",
    "Resolution Agent",
    "Execution Agent",
    "Deterministic Verification",
    "Communication Agent",
  ];

  const [activeAgent, setActiveAgent] = useState(-1);

  useEffect(() => {
    if (!loggedIn) {
      return;
    }

    const eventSource = new EventSource(
      `${API_URL}/api/support/events`,
      {
        withCredentials: true,
      }
    );

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type !== "agent") {
          return;
        }

        const agentIndex = agents.indexOf(data.agent);

        if (agentIndex === -1) {
          return;
        }

        if (data.status === "started") {
          setActiveAgent(agentIndex);
        }

        if (data.status === "completed") {
          setActiveAgent((current) =>
            Math.max(current, agentIndex + 1)
          );
        }
      } catch {
        // Ignore invalid SSE messages
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, [loggedIn]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          customerId,
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Login failed");
      }

      setLoggedIn(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in"
      );
    } finally {
      setLoading(false);
    }
  }
 
  async function handleSupport(e: React.FormEvent) {
    e.preventDefault();

    if (!message.trim() || supportRequestInFlight.current) {
      return;
    }

    supportRequestInFlight.current = true;
    const userMessage = message.trim();

    setMessage("");

    setMessages((current) => [
      ...current,
      {
        id: Date.now(),
        type: "user",
        text: userMessage,
      },
    ]);

 setWorkflowStatus("processing");
setActiveAgent(0);
setSupportLoading(true);
setResolutionData(null);
setError("");

    try {
      const response = await fetch(
       `${API_URL}/api/support`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            message: userMessage,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.details || data.error || "Support request failed"
        );
      }

      setResolutionData({
  action: data.action,
  execution: data.execution,
});

      setMessages((current) => [
        ...current,
        {
          id: Date.now() + 1,
          type: "agent",
          text: data.message,
        },
      ]);

      setWorkflowStatus("completed");
setActiveAgent(agents.length);
    } catch (err) {
      setWorkflowStatus("idle");
setActiveAgent(-1);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to process your request"
      );
    } finally {
      supportRequestInFlight.current = false;
      setSupportLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch(`${API_URL}/api/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: "{}",
      });
    } finally {
      setLoggedIn(false);
      setMessages([]);
      setWorkflowStatus("idle");
      setCustomerId("");
      setPassword("");
    }
  }

  if (!loggedIn) {
    return (
      <div className="min-h-screen bg-[#f6f7fb] text-slate-900">
        <div className="mx-auto flex min-h-screen max-w-7xl items-center px-6 py-10">
          <div className="grid w-full overflow-hidden rounded-3xl bg-white shadow-[0_25px_80px_rgba(15,23,42,0.10)] lg:grid-cols-2">

            <div className="relative hidden min-h-[650px] overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
              <div className="absolute -right-32 -top-32 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
              <div className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />

              <div className="relative">
                <div className="mb-8 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                    <Sparkles size={20} />
                  </div>

                  <span className="text-lg font-semibold">
                    SupportFlow
                  </span>
                </div>

                <div className="max-w-lg">
                  <p className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-indigo-300">
                    Autonomous Support
                  </p>

                  <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight">
                    Support that
                    <span className="block text-indigo-300">
                      actually solves.
                    </span>
                  </h1>

                  <p className="mt-6 max-w-md text-base leading-7 text-slate-300">
                    Get help from an intelligent support system that
                    investigates your issue, checks company policies,
                    and resolves eligible requests automatically.
                  </p>
                </div>
              </div>

              <div className="relative grid grid-cols-3 gap-3">
                {[
                  ["24/7", "Availability"],
                  ["AI", "Investigation"],
                  ["Fast", "Resolution"],
                ].map(([title, subtitle]) => (
                  <div
                    key={title}
                    className="rounded-2xl border border-white/10 bg-white/5 p-4"
                  >
                    <p className="text-2xl font-semibold">{title}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {subtitle}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex min-h-[650px] items-center justify-center p-8 sm:p-12">
              <div className="w-full max-w-md">

                <div className="mb-8">
                  <p className="mb-3 text-sm font-medium text-indigo-600">
                    Customer Portal
                  </p>

                  <h2 className="text-3xl font-semibold tracking-tight">
                    Welcome back
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    Sign in to manage your support requests and
                    get help with your orders.
                  </p>
                </div>

                <form onSubmit={handleLogin} className="space-y-5">

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Customer ID
                    </label>

                    <input
                      type="text"
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      placeholder="e.g. CUS101"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Password
                    </label>

                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                      required
                    />
                  </div>

                  {error && (
                    <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {error}
                    </div>
                  )}

                  <button
                    disabled={loading}
                    className="group flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-3.5 text-sm font-medium text-white transition hover:bg-indigo-600 disabled:opacity-60"
                  >
                    {loading ? "Signing in..." : "Sign in"}

                    {!loading && (
                      <ArrowRight
                        size={17}
                        className="transition-transform group-hover:translate-x-1"
                      />
                    )}
                  </button>
                </form>

                <div className="mt-8 flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <ShieldCheck
                    size={20}
                    className="text-emerald-600"
                  />

                  <p className="text-xs leading-5 text-slate-500">
                    Your session is protected with secure
                    authentication and HTTP-only cookies.
                  </p>
                </div>

                <p className="mt-8 text-center text-xs text-slate-400">
                  Autonomous Support Resolution Agent
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-900">

      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">

          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-white">
              <Sparkles size={18} />
            </div>

            <div>
              <p className="text-sm font-semibold">
                SupportFlow
              </p>
              <p className="text-[11px] text-slate-400">
                Autonomous Support
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <UserRound size={16} />
              </div>

              <span className="text-sm font-medium">
                {customerId}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut size={16} />
              <span className="hidden sm:block">Logout</span>
            </button>
          </div>

        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">

        {/* Welcome */}
        <div className="mb-8">
          <p className="text-sm font-medium text-indigo-600">
            Customer Dashboard
          </p>

          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            How can we help today?
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Tell us what happened. Our support agents will
            investigate and find the best resolution.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">

          {/* Chat */}
          <section className="flex min-h-[650px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <MessageCircle size={19} />
                </div>

                <div>
                  <p className="text-sm font-semibold">
                    Support Assistant
                  </p>
                  <p className="text-xs text-emerald-600">
                    ● Online
                  </p>
                </div>
              </div>

              <Headphones size={19} className="text-slate-400" />
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">

              {messages.length === 0 && (
                <div className="flex min-h-[420px] items-center justify-center">
                  <div className="max-w-md text-center">

                    <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                      <Sparkles size={25} />
                    </div>

                    <h2 className="text-xl font-semibold">
                      Your AI support team is ready
                    </h2>

                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      Describe your issue below. The system can
                      investigate orders, check policies, and
                      resolve eligible support requests.
                    </p>

                    <div className="mt-6 grid grid-cols-2 gap-3 text-left">
                      {[
                        "My delivery is delayed",
                        "Where is my order?",
                        "I have a payment issue",
                        "I need help with an order",
                      ].map((item) => (
                        <button
                          key={item}
                          onClick={() => setMessage(item)}
                          className="rounded-xl border border-slate-200 p-3 text-xs text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          {item}
                        </button>
                      ))}
                    </div>

                  </div>
                </div>
              )}

              {messages.map((item) => (
                <div
                  key={item.id}
                  className={`flex ${
                    item.type === "user"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                      item.type === "user"
                        ? "rounded-br-md bg-slate-950 text-white"
                        : "rounded-bl-md bg-slate-100 text-slate-700"
                    }`}
                  >
                    {item.text}
                  </div>
                </div>
              ))}

              {supportLoading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3">
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-500" />
                      Investigating your request...
                    </div>
                  </div>
                </div>
              )}

            </div>

            {error && (
              <div className="mx-6 mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <form
              onSubmit={handleSupport}
              className="border-t border-slate-100 p-4"
            >
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2 focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-500/10">

                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your issue..."
                  disabled={supportLoading}
                  className="flex-1 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-slate-400"
                />

                <button
                  disabled={!message.trim() || supportLoading}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950 text-white transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowRight size={18} />
                </button>

              </div>
            </form>

          </section>

          {/* Right Panel */}
          <aside className="space-y-5">

            {/* Workflow */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">
                    Agent Activity
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {workflowStatus === "processing"
                      ? "Processing request"
                      : workflowStatus === "completed"
                        ? "Workflow complete"
                        : "Ready"}
                  </p>
                </div>

                <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                  <Sparkles size={17} />
                </div>
              </div>

             <div className="space-y-4">
{agents.map((agent, index) => {
  const isCompleted =
    workflowStatus === "completed" || index < activeAgent;

  const isActive =
    workflowStatus === "processing" &&
    index === activeAgent;

  return (
    <div
      key={agent}
      className="flex items-center gap-3"
    >
      {/* Status Circle */}
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all ${
          isCompleted
            ? "bg-emerald-100 text-emerald-600"
            : isActive
              ? "bg-indigo-100 text-indigo-600"
              : "bg-slate-100 text-slate-400"
        }`}
      >
        {isCompleted ? (
          <span className="text-xs font-bold">✓</span>
        ) : isActive ? (
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-indigo-500" />
        ) : (
          <span className="text-[10px] font-medium">
            {index + 1}
          </span>
        )}
      </div>

      {/* Agent Name + Status */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xs ${
              isCompleted
                ? "font-medium text-slate-700"
                : isActive
                  ? "font-semibold text-indigo-600"
                  : "text-slate-400"
            }`}
          >
            {agent}
          </span>

          <span
            className={`text-[10px] ${
              isCompleted
                ? "text-emerald-500"
                : isActive
                  ? "text-indigo-500"
                  : "text-slate-400"
            }`}
          >
            {isCompleted
              ? "Done"
              : isActive
                ? "Working..."
                : "Waiting"}
          </span>
        </div>

        {isActive && (
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-indigo-400" />
          </div>
        )}
      </div>
    </div>
  );
})}
              </div>
            </div>

         {workflowStatus === "completed" && resolutionData && (
  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="mb-4 flex items-center justify-between">
      <div>
        <p className="text-sm font-semibold text-slate-800">
          Resolution Summary
        </p>

        <p className="mt-0.5 text-[11px] text-slate-400">
          Latest support request
        </p>
      </div>

      <div className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-medium text-emerald-600">
        Resolved
      </div>
    </div>

    <div className="space-y-3">

      {/* Issue */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">
          Issue
        </span>

        <span className="text-xs font-medium text-slate-700">
          Delivery Delay
        </span>
      </div>

      {/* Order */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">
          Order
        </span>

        <span className="text-xs font-medium text-slate-700">
          ORD101 · Wireless Headphones
        </span>
      </div>

      {/* Action */}
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs text-slate-400">
          Action
        </span>

        <span className="text-right text-xs font-medium text-slate-700">
          {resolutionData.action === "RESOLVE_DELIVERY_DELAY"
            ? "Resolve Delivery Delay"
            : resolutionData.action}
        </span>
      </div>

      {/* Status */}
      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-xs text-slate-400">
          Status
        </span>

        <span className="text-xs font-medium text-emerald-600">
          Successfully Resolved
        </span>
      </div>

    </div>
  </div>
)}

            {/* Quick Info */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

              <p className="text-sm font-semibold">
                Support capabilities
              </p>

              <div className="mt-4 space-y-3">

                <div className="flex gap-3">
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                    <Package size={16} />
                  </div>

                  <div>
                    <p className="text-xs font-medium">
                      Order Investigation
                    </p>
                    <p className="mt-1 text-[11px] leading-4 text-slate-400">
                      Check order and delivery status.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
                    <ShieldCheck size={16} />
                  </div>

                  <div>
                    <p className="text-xs font-medium">
                      Policy Verification
                    </p>
                    <p className="mt-1 text-[11px] leading-4 text-slate-400">
                      Apply documented support policies.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="rounded-lg bg-violet-50 p-2 text-violet-600">
                    <Search size={16} />
                  </div>

                  <div>
                    <p className="text-xs font-medium">
                      Automated Resolution
                    </p>
                    <p className="mt-1 text-[11px] leading-4 text-slate-400">
                      Resolve eligible requests automatically.
                    </p>
                  </div>
                </div>

              </div>
            </div>

          </aside>

        </div>
      </main>
    </div>
  );
}

export default App;