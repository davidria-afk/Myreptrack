import { useEffect, useState, type ReactNode } from "react";
import {
  api,
  callback,
  linkType,
  failedLink,
  type Member,
  type Translate,
} from "./client";
export function Auth({
  children,
  t,
  language,
}: {
  children: (m: Member) => ReactNode;
  t: Translate;
  language: () => void;
}) {
  const [id, identify] = useState<string | null>();
  const [member, setMember] = useState<Member>();
  const [offline, setOffline] = useState(false);
  const [denied, deny] = useState(false);
  const [mode, show] = useState(
    ["invite", "recovery"].includes(linkType ?? "") ? "change" : "login",
  );
  const [message, tell] = useState(
    failedLink
      ? t("Link ongeldig of verlopen.", "Invalid or expired link.")
      : "",
  );
  const [busy, working] = useState(false);
  useEffect(() => {
    const { data } = api().auth.onAuthStateChange((event, session) => {
      identify(session?.user.id ?? null);
      if (event === "PASSWORD_RECOVERY") show("change");
      if (!session) {
        setMember(undefined);
        deny(false);
        show("login");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!id) return;
    let valid = true;
    async function check() {
      if (!navigator.onLine) {
        const owner = id!;
        const stored = await import("./workout")
          .then(({ active, pending }) =>
            Promise.all([active.get(owner), pending(owner)]),
          )
          .catch(() => null);
        if (!valid) return;
        setOffline(true);
        if (stored && (stored[0] || stored[1].length)) {
          setMember({ id: owner, role: "member", blocked: false });
          deny(false);
        }
        return;
      }
      const { data, error } = await api()
        .from("members")
        .select("id,role,blocked")
        .eq("id", id)
        .single();
      if (!valid) return;
      if (error && !navigator.onLine) return;
      setOffline(false);
      if (!data || data.blocked) {
        deny(true);
        setMember(undefined);
        return;
      }
      deny(false);
      setMember(data);
      await api().rpc("record_activity");
    }
    void check();
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    return () => {
      valid = false;
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
    };
  }, [id]);
  if (member && member.id === id && mode !== "change") return children(member);
  const change = mode === "change" && !!id;
  const reset = mode === "reset";
  const heading = change
    ? t("Wachtwoord instellen", "Set password")
    : reset
      ? t("Wachtwoord vergeten", "Reset password")
      : t("Aanmelden", "Sign in");
  return (
    <main className="wrap">
      <section className="panel account mx-auto max-w-md">
        <div className="flex items-center justify-between">
          <img
            width="58"
            src={import.meta.env.BASE_URL + "logo.svg"}
            alt="MYREPTRACK"
          />
          <button onClick={language}>{t("English", "Nederlands")}</button>
        </div>
        <h1>
          Myrep<span className="accent">track</span>
        </h1>
        <small>{t("Alleen op uitnodiging", "By invitation only")}</small>
        {id === undefined || (id && !member && !denied) ? (
          <p>
            {offline
              ? t(
                  "Maak verbinding om je account te laden.",
                  "Connect to load your account.",
                )
              : t("Even geduld…", "Loading…")}
          </p>
        ) : denied ? (
          <>
            <p>
              {t(
                "Geen toegang. Controleer je verbinding of neem contact op met de beheerder.",
                "Access unavailable. Check your connection or contact your administrator.",
              )}
            </p>
            <button onClick={() => api().auth.signOut({ scope: "local" })}>
              {t("Afmelden", "Sign out")}
            </button>
          </>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const values = new FormData(e.currentTarget);
              const email = String(values.get("email")).trim();
              const password = String(values.get("password"));
              working(true);
              tell("");
              try {
                if (reset) {
                  const { error } = await api().auth.resetPasswordForEmail(
                    email,
                    {
                      redirectTo: callback,
                    },
                  );
                  if (error) throw error;
                  tell(
                    t(
                      "Als je account bestaat, controleer dan je mailbox.",
                      "If you have an account, check your inbox.",
                    ),
                  );
                } else if (change) {
                  const { error } = await api().auth.updateUser({ password });
                  if (error) throw error;
                  show("login");
                } else {
                  localStorage.remember = values.has("remember") ? "yes" : "no";
                  const { error } = await api().auth.signInWithPassword({
                    email,
                    password,
                  });
                  if (error) throw error;
                }
              } catch {
                tell(
                  t(
                    "Niet gelukt. Controleer je gegevens of probeer opnieuw.",
                    "Check your details or try again.",
                  ),
                );
              } finally {
                working(false);
              }
            }}
          >
            <h2>{heading}</h2>
            {!change && (
              <label>
                E-mail
                <input
                  required
                  type="email"
                  name="email"
                  autoComplete="email"
                />
              </label>
            )}
            {!reset && (
              <label>
                {change
                  ? t(
                      "Nieuw wachtwoord (min. 8 tekens)",
                      "New password (min. 8 characters)",
                    )
                  : t("Wachtwoord", "Password")}
                <input
                  type="password"
                  required
                  name="password"
                  minLength={change ? 8 : 1}
                  autoComplete={change ? "new-password" : "current-password"}
                />
              </label>
            )}
            {!reset && !change && (
              <label>
                <input
                  type="checkbox"
                  name="remember"
                  defaultChecked={localStorage.remember === "yes"}
                />{" "}
                {t("Aangemeld blijven", "Stay signed in")}
              </label>
            )}
            <button disabled={busy} className="cta">
              {heading}
            </button>
            {!change && (
              <button
                type="button"
                onClick={() => {
                  show(reset ? "login" : "reset");
                  tell("");
                }}
              >
                {reset
                  ? t("Terug", "Back")
                  : t("Wachtwoord vergeten?", "Forgot password?")}
              </button>
            )}
          </form>
        )}
        <p role="status">{message}</p>
      </section>
    </main>
  );
}
