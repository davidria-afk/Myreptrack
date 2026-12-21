import { useEffect, useState } from "react";
import { api, type Translate, type Member } from "./client";
type Props = { t: Translate; member: Member };
type Profile = {
  display_name: string;
  age: number | null;
  height_cm: number | null;
  goals: string;
};
type Entry = Member & {
  email: string;
  pending: boolean;
  last_active: string | null;
};
function useFeedback(t: Translate) {
  const [message, set] = useState("");
  const [busy, working] = useState(false);
  async function run(task: () => Promise<unknown>) {
    working(true);
    set("");
    try {
      await task();
      set(t("Gelukt.", "Done."));
    } catch {
      set(
        t(
          "Niet gelukt. Controleer je verbinding en toegangsrechten.",
          "Failed. Check your connection and permissions.",
        ),
      );
    } finally {
      working(false);
    }
  }
  return { run, busy, status: <p role="status">{message}</p> };
}
async function remove(id: string) {
  const { error } = await api().functions.invoke("accounts", {
    body: { action: "delete", id },
  });
  if (error) throw error;
}
export function Account({ member, t }: Props) {
  const [profile, set] = useState<Profile | null>();
  const { run, busy, status } = useFeedback(t);
  useEffect(() => {
    api()
      .from("profiles")
      .select("display_name,age,height_cm,goals")
      .eq("id", member.id)
      .single()
      .then(({ data }) => set(data));
  }, [member.id]);
  return (
    <section className="account">
      <h2>{t("Mijn profiel", "My profile")}</h2>
      {profile === null && t("Profiel niet beschikbaar", "Profile unavailable")}
      {profile && (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void run(async () => {
              const changes = {
                display_name: String(form.get("name")).trim(),
                age: Number(form.get("age")) || null,
                height_cm: Number(form.get("height")) || null,
                goals: String(form.get("goals")),
              };
              const { error } = await api()
                .from("profiles")
                .update(changes)
                .eq("id", member.id)
                .select("id")
                .single();
              if (error) throw error;
            });
          }}
        >
          <label>
            {t("Naam", "Name")}
            <input
              name="name"
              defaultValue={profile.display_name}
              maxLength={60}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              {t("Leeftijd", "Age")}
              <input
                type="number"
                min={1}
                max={120}
                name="age"
                defaultValue={profile.age ?? ""}
              />
            </label>
            <label>
              {t("Lengte", "Height")} (cm)
              <input
                type="number"
                name="height"
                min={30}
                max={300}
                defaultValue={profile.height_cm ?? ""}
              />
            </label>
          </div>
          <label>
            {t("Doelen", "Goals")}
            <textarea
              name="goals"
              defaultValue={profile.goals}
              maxLength={500}
            />
          </label>
          <button className="cta" disabled={busy}>
            {t("Opslaan", "Save")}
          </button>
        </form>
      )}
      <details>
        <summary>{t("Wachtwoord wijzigen", "Change password")}</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const password = String(new FormData(form).get("password"));
            void run(async () => {
              const { error } = await api().auth.updateUser({ password });
              if (error) throw error;
              form.reset();
            });
          }}
        >
          <label>
            {t(
              "Nieuw wachtwoord (min. 8 tekens)",
              "New password (min. 8 characters)",
            )}
            <input
              type="password"
              autoComplete="new-password"
              name="password"
              required
              minLength={8}
            />
          </label>
          <button disabled={busy}>{t("Wijzigen", "Change")}</button>
        </form>
      </details>
      {status}
      <button
        disabled={busy}
        onClick={() =>
          run(async () => {
            const hasLocal = await import("./workout")
              .then(
                async ({ active, pending }) =>
                  !!(await active.get(member.id)) ||
                  (await pending(member.id)).length > 0,
              )
              .catch(() => true);
            if (
              hasLocal &&
              !confirm(
                t(
                  "Je training staat nog op dit toestel. Meld hier opnieuw aan om ze te hervatten of te synchroniseren. Toch afmelden?",
                  "Your workout is still on this device. Sign in here again to resume or sync. Sign out anyway?",
                ),
              )
            )
              return;
            const { error } = await api().auth.signOut({ scope: "local" });
            if (error) throw error;
          })
        }
      >
        {t("Afmelden", "Sign out")}
      </button>
      {member.role === "admin" && (
        <small>
          {t(
            "Stel voor verwijdering een tweede beheerder aan.",
            "Appoint another administrator before deleting your account.",
          )}
        </small>
      )}
      <button
        disabled={busy}
        onClick={() => {
          if (
            confirm(
              t(
                "Account, profiel en oefenfoto’s definitief verwijderen?",
                "Permanently delete account, profile and exercise photos?",
              ),
            )
          )
            void run(async () => {
              await remove(member.id);
              await api().auth.signOut({ scope: "local" });
            });
        }}
      >
        {t("Account verwijderen", "Delete account")}
      </button>
    </section>
  );
}
export function Directory({ t, member }: Props) {
  const [list, set] = useState<Entry[]>([]);
  const { run, busy, status } = useFeedback(t);
  const [failed, fail] = useState(false);
  async function load() {
    const { data, error } = await api().rpc("member_directory");
    fail(!!error);
    set(data ?? []);
  }
  useEffect(() => {
    void load();
  }, []);
  function act(action: string, entry: Partial<Entry>) {
    void run(async () => {
      if (action === "delete") await remove(entry.id!);
      else {
        const { error } = await api().functions.invoke("accounts", {
          body: { action, id: entry.id, email: entry.email },
        });
        if (error) throw error;
      }
      await load();
    });
  }
  return (
    <section className="account panel mt-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          act("invite", {
            email: String(new FormData(e.currentTarget).get("email")).trim(),
          });
        }}
      >
        <label>
          E-mail
          <input required type="email" name="email" />
        </label>
        <button className="cta mt-3" disabled={busy}>
          {t("Uitnodigen", "Invite")}
        </button>
      </form>
      {status}
      {failed && t("Laden mislukt", "Loading failed")}
      {list.map((entry) => (
        <article key={entry.id} className="border-t py-4">
          <strong className="break-all">{entry.email}</strong>
          <small>
            {entry.role === "admin"
              ? t("Beheerder", "Admin")
              : t("Lid", "Member")}{" "}
            ·{" "}
            {entry.blocked
              ? t("Geblokkeerd", "Blocked")
              : entry.pending
                ? t("Uitgenodigd", "Invited")
                : t("Actief", "Active")}
          </small>
          {entry.last_active && (
            <small>
              {t("Laatst actief", "Last active")} ·{" "}
              {new Date(entry.last_active).toLocaleString()}
            </small>
          )}
          {entry.id !== member.id && entry.role !== "admin" && (
            <>
              {entry.pending && !entry.blocked && (
                <button disabled={busy} onClick={() => act("invite", entry)}>
                  {t("Opnieuw uitnodigen", "Resend invite")}
                </button>
              )}
              <button
                disabled={busy}
                onClick={() => act(entry.blocked ? "unblock" : "block", entry)}
              >
                {entry.blocked
                  ? t("Deblokkeren", "Unblock")
                  : t("Blokkeren", "Block")}
              </button>
              {!entry.pending && !entry.blocked && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (confirm(t("Beheerder maken?", "Make administrator?")))
                      act("promote", entry);
                  }}
                >
                  {t("Beheerder maken", "Promote")}
                </button>
              )}
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "Account en oefenfoto’s definitief verwijderen? ",
                        "Permanently delete account and exercise photos? ",
                      ) + entry.email,
                    )
                  )
                    act("delete", entry);
                }}
              >
                {t("Verwijderen", "Delete")}
              </button>
            </>
          )}
        </article>
      ))}
    </section>
  );
}
