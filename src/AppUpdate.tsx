import { useEffect, useState } from "react";
import type { Translate } from "./client";

export function AppUpdate({
  t,
  settings,
}: {
  t: Translate;
  settings: boolean;
}) {
  const [status, set] = useState<
    "idle" | "checking" | "ready" | "current" | "failed"
  >("idle");
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let controlled = !!sw.controller;
    function changed() {
      if (controlled && sw.controller) set("ready");
      controlled = !!sw.controller;
    }
    function checkOnReturn() {
      if (document.visibilityState === "visible" && navigator.onLine)
        void sw
          .getRegistration()
          .then((r) => r?.update())
          .catch(() => {});
    }
    sw.addEventListener("controllerchange", changed);
    document.addEventListener("visibilitychange", checkOnReturn);
    return () => {
      sw.removeEventListener("controllerchange", changed);
      document.removeEventListener("visibilitychange", checkOnReturn);
    };
  }, []);
  async function check() {
    set("checking");
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) throw Error();
      const previous = registration.active;
      await registration.update();
      const worker =
        registration.installing ?? registration.waiting ?? registration.active;
      if (!worker || worker === previous) {
        set((s) => (s === "ready" ? s : "current"));
        return;
      }
      const inspect = () => {
        if (worker.state === "activated") set("ready");
        if (worker.state === "redundant") set("failed");
      };
      worker.addEventListener("statechange", inspect);
      inspect();
    } catch {
      set("failed");
    }
  }
  if (status === "ready")
    return (
      <aside className="panel p-4 my-3" role="status">
        <p>
          {t(
            "Update beschikbaar. Sla eerst je wijzigingen op.",
            "Update available. Save your changes first.",
          )}
        </p>
        <button className="cta mt-2" onClick={() => location.reload()}>
          {t("App vernieuwen", "Reload app")}
        </button>
      </aside>
    );
  if (!settings || !("serviceWorker" in navigator)) return null;
  return (
    <div className="my-3">
      <button disabled={status === "checking"} onClick={check}>
        {t("Controleer op updates", "Check for updates")}
      </button>
      <span role="status">
        {status === "current"
          ? t(" Geen nieuwe update gevonden.", " No new update found.")
          : status === "failed"
            ? t(
                " Controle mislukt. Probeer opnieuw.",
                " Check failed. Try again.",
              )
            : status === "checking"
              ? " …"
              : ""}
      </span>
    </div>
  );
}
