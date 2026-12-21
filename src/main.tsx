import { AppUpdate } from "./AppUpdate";
import { ExerciseLibrary } from "./ExerciseLibrary";
import { Auth } from "./Auth";
import { Account, Directory } from "./Account";
import { configured, incomplete, type Member } from "./client";
import { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  Dumbbell,
  Library,
  ChartNoAxesCombined,
  PersonStanding,
  Settings,
  ArrowRight,
  CalendarDays,
  Timer,
  TrendingUp,
  Minus,
  Ruler,
  Check,
  ChevronRight,
  Shield,
  History,
  type LucideIcon,
} from "lucide-react";
import { routes, route, library } from "./model";
import "@fontsource/barlow-condensed/latin-800.css";
import "./style.css";
const TrainingHub = lazy(async () => ({
  default: (await import("./TrainingHub")).TrainingHub,
}));
const Trends = lazy(() => import("./Trends"));
const icons = [Home, Dumbbell, Library, ChartNoAxesCombined, PersonStanding];
type Translate = (nl: string, en: string) => string;

function Row({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  href?: string;
}) {
  const content = (
    <>
      <Icon className="accent shrink-0" />
      <div className="grow">
        <strong>{label}</strong>
        <small>{value}</small>
      </div>
      {href && <ChevronRight />}
    </>
  );
  return href ? (
    <a className="row" href={href}>
      {content}
    </a>
  ) : (
    <div className="row">{content}</div>
  );
}
function Dashboard({ t }: { t: Translate }) {
  return (
    <>
      <section className="hero">
        <p>Every Rep Counts</p>
        <h1>
          {t("Klaar om", "Ready to")}
          <br />
          {t("te knallen", "train")}
          <span>?</span>
        </h1>
        <a href="#training" className="cta">
          {t("Start training", "Start workout")}
          <ArrowRight size={19} />
        </a>
      </section>
      <div className="columns">
        <section>
          <h2>{t("Deze maand", "This month")}</h2>
          <div className="panel flex stats">
            <div>
              <CalendarDays />
              <b>12</b>
              <small>{t("Trainingen", "Workouts")}</small>
            </div>
            <div>
              <Timer />
              <b>{t("9u 24m", "9h 24m")}</b>
              <small>{t("Trainingstijd", "Training time")}</small>
            </div>
          </div>
        </section>
        <section>
          <h2>{t("Deze week", "This week")}</h2>
          <div className="panel week">
            {t("Ma Di Wo Do Vr Za Zo", "Mo Tu We Th Fr Sa Su")
              .split(" ")
              .map((day, i) => (
                <div key={day}>
                  {day}
                  <div>
                    {[0, 2, 4].includes(i) ? (
                      <Check
                        aria-label={t("Getraind", "Completed")}
                        strokeWidth={3}
                      />
                    ) : (
                      <Minus aria-label={t("Rust", "Rest")} />
                    )}
                  </div>
                </div>
              ))}
          </div>
        </section>
        <section>
          <h2>{t("Laatste training", "Last workout")}</h2>
          <div className="panel">
            <Row
              icon={Dumbbell}
              label={t("Bovenlichaam", "Upper body") + " A"}
              value={t("Gisteren", "Yesterday") + " · 48 min · 18 sets"}
              href="#training"
            />
          </div>
        </section>
        <section>
          <h2>{t("Aandachtspunten", "Insights")}</h2>
          <div className="panel">
            <Row
              icon={TrendingUp}
              label={t("Verhoog je gewicht", "Increase weight")}
              value="Bench press · 65 → 67.5 kg"
              href="#progress"
            />
            <Row
              icon={Minus}
              label="Plateau"
              value={t("Lat pulldown · 32 dagen", "Lat pulldown · 32 days")}
              href="#progress"
            />
            <Row
              icon={Ruler}
              label={t("Tijd voor je maandmeting", "Monthly check-in due")}
              value={t("Bekijk je metingen", "View measurements")}
              href="#body"
            />
          </div>
        </section>
      </div>
    </>
  );
}
function Training({ t }: { t: Translate }) {
  const [selected, select] = useState("");
  const upper = t("Bovenlichaam", "Upper body") + " A";
  return (
    <>
      <h2>{t("Kies een training", "Choose a workout")}</h2>
      <div className="panel">
        {[
          t("Vrije training", "Free workout"),
          t("Herhaal", "Repeat") + " · " + upper,
          upper,
          t("Onderlichaam B", "Lower body B"),
        ].map((name, i) => (
          <button
            key={name}
            className="row w-full"
            aria-pressed={selected === name}
            onClick={() => select(name)}
          >
            <Dumbbell />
            {name}
            <small className="ml-auto">
              {i > 1 ? t("Schema", "Plan") : ""}
            </small>
            <ChevronRight />
          </button>
        ))}
      </div>
      {selected && (
        <section aria-live="polite">
          <h2>{selected}</h2>
          <div className="panel p-5">
            {selected === t("Vrije training", "Free workout")
              ? t("Geen vaste oefeningen", "No preset exercises")
              : selected.endsWith("B")
                ? "Goblet squat · Romanian deadlift"
                : "Bench press · Lat pulldown"}
            <small>
              {t(
                "Voorbeeld · sets opslaan volgt in fase 3.",
                "Preview · set logging arrives in phase 3.",
              )}
            </small>
          </div>
        </section>
      )}
      <h2>{t("Geschiedenis", "History")}</h2>
      <div className="panel">
        <Row
          icon={History}
          label={upper}
          value={t("Gisteren", "Yesterday") + " · 48 min · 18 sets"}
        />
      </div>
    </>
  );
}
function Exercises({ t }: { t: Translate }) {
  const [filter, set] = useState(0);
  return (
    <>
      <div className="flex gap-2 my-5 flex-wrap">
        {[
          t("Alle", "All"),
          t("Persoonlijk", "Personal"),
          t("Gedeeld", "Shared"),
        ].map((v, i) => (
          <button key={v} aria-pressed={filter === i} onClick={() => set(i)}>
            {v}
          </button>
        ))}
      </div>
      <div className="panel">
        {library(filter).map((e) => (
          <Row
            key={e.name}
            icon={Dumbbell}
            label={e.name}
            value={
              e.kg +
              " kg · " +
              (e.personal
                ? t("Persoonlijk", "Personal")
                : t("Gedeeld", "Shared"))
            }
          />
        ))}
      </div>
    </>
  );
}
function App() {
  const [page, setPage] = useState(route(location.hash));
  const [english, language] = useState(localStorage.lang === "en");
  const [light, theme] = useState(localStorage.theme === "light");
  const t: Translate = (nl, en) => (english ? en : nl);
  const names = [
    "Home",
    "Training",
    t("Oefeningen", "Exercises"),
    t("Progressie", "Progress"),
    t("Lichaam", "Body"),
    t("Instellingen", "Settings"),
    t("Beheer", "Administration"),
  ];
  useEffect(() => {
    const change = () => {
      setPage(route(location.hash));
      window.scrollTo(0, 0);
      document.querySelector("main")?.focus();
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.documentElement.lang = localStorage.lang = english ? "en" : "nl";
    localStorage.theme = light ? "light" : "dark";
  }, [english, light]);
  function render(member?: Member) {
    return (
      <div className={light ? "app light" : "app"}>
        <header>
          <div className="wrap flex items-center gap-2">
            <a href="#home" className="brand">
              <img
                width="42"
                height="42"
                alt=""
                src={import.meta.env.BASE_URL + "logo.svg"}
              />
              MYREP<span>TRACK</span>
            </a>
            <nav>
              {icons.map((Icon, i) => (
                <a
                  key={i}
                  href={"#" + routes[i]}
                  aria-current={page === routes[i] ? "page" : undefined}
                >
                  <Icon size={21} />
                  {names[i]}
                </a>
              ))}
            </nav>
            <span className="badge ml-auto">
              {member &&
              ["settings", "admin", "exercises", "training"].includes(page)
                ? t("Account", "Account")
                : "Demo"}
            </span>
            <a className="settings" href="#settings" aria-label={names[5]}>
              <Settings />
            </a>
          </div>
        </header>
        <main className="wrap" tabIndex={-1}>
          <AppUpdate t={t} settings={page === "settings"} />
          {page !== "home" && <h1>{names[routes.indexOf(page)]}</h1>}
          {page === "home" && <Dashboard t={t} />}
          {page === "training" &&
            (member ? (
              <Suspense fallback="…">
                <TrainingHub owner={member.id} key={member.id} t={t} />
              </Suspense>
            ) : (
              <Training t={t} />
            ))}
          {page === "exercises" &&
            (member ? (
              <ExerciseLibrary owner={member.id} key={member.id} t={t} />
            ) : (
              <Exercises t={t} />
            ))}
          {(page === "progress" || page === "body") && (
            <Suspense fallback="…">
              <Trends body={page === "body"} t={t} />
            </Suspense>
          )}
          {page === "settings" && (
            <div className="panel mt-6">
              <button className="row w-full" onClick={() => language(!english)}>
                {t("Taal", "Language")}
                <strong className="ml-auto">
                  {english ? "English" : "Nederlands"} ⇄
                </strong>
              </button>
              <button className="row w-full" onClick={() => theme(!light)}>
                {t("Thema", "Theme")}
                <strong className="ml-auto">
                  {light ? t("Licht", "Light") : t("Donker", "Dark")} ⇄
                </strong>
              </button>
              {member && <Account member={member} t={t} />}
              {(!member || member.role === "admin") && (
                <Row
                  icon={Shield}
                  label={names[6]}
                  value={member ? "" : "Demo"}
                  href="#admin"
                />
              )}
            </div>
          )}
          {page === "admin" &&
            member &&
            (member.role === "admin" ? (
              <Directory t={t} member={member} />
            ) : (
              <p>{t("Geen toegang", "Access denied")}</p>
            ))}
          {page === "admin" && !member && (
            <div className="panel mt-6">
              <Row
                icon={Shield}
                label={t("Gebruikers", "Users")}
                value={t(
                  "3 fictieve accounts · alleen weergave",
                  "3 fictional accounts · read only",
                )}
              />
            </div>
          )}
          <footer>
            {member
              ? t(
                  "Statistieken en metingen zijn voorbeelden. Je schema’s en eigen oefeningen zijn privé.",
                  "Stats and measurements are examples. Your plans and personal exercises are private.",
                )
              : t(
                  "Demo met fictieve gegevens · geen cloudsynchronisatie",
                  "Demo with synthetic data · no cloud sync",
                )}
          </footer>
        </main>
      </div>
    );
  }
  if (incomplete)
    return (
      <main role="alert">
        {t(
          "Onvolledige aanmeldconfiguratie",
          "Incomplete sign-in configuration",
        )}
      </main>
    );
  return configured ? (
    <div className={light ? "app light" : "app"}>
      <Auth language={() => language(!english)} t={t}>
        {(member) => render(member)}
      </Auth>
    </div>
  ) : (
    render()
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker
      .register(import.meta.env.BASE_URL + "sw.js", {
        scope: import.meta.env.BASE_URL,
        updateViaCache: "none",
      })
      .catch(() => {});
  });
}
