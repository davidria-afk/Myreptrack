import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Timer } from "lucide-react";
import type { Translate } from "./client";
import type { Draft } from "./workout";

export function duration(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function chime(context: AudioContext) {
  const tone = context.createOscillator(),
    gain = context.createGain();
  const start = context.currentTime;
  tone.frequency.value = 740;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
  tone.connect(gain).connect(context.destination);
  tone.start(start);
  tone.stop(start + 0.5);
}

export function useRestSound(owner: string, until: number, remaining: number) {
  const key = "myreptrack-rest-" + owner;
  const [enabled, setEnabled] = useState(
    () => localStorage.getItem(key) === "on",
  );
  const [failed, fail] = useState(false);
  const context = useRef<AudioContext | null>(null);
  const notified = useRef(until <= Date.now() ? until : 0);
  useEffect(
    () => () => {
      void context.current?.close();
      context.current = null;
    },
    [],
  );
  async function prepare(preview = false) {
    try {
      const ctx = (context.current ??= new AudioContext());
      await ctx.resume();
      if (ctx.state !== "running") throw Error();
      fail(false);
      if (preview) chime(ctx);
    } catch {
      fail(true);
    }
  }
  function toggle() {
    const next = !enabled;
    setEnabled(next);
    localStorage.setItem(key, next ? "on" : "off");
    fail(false);
    if (next) void prepare(true);
  }
  useEffect(() => {
    if (!until || remaining || notified.current === until) return;
    notified.current = until;
    if (Date.now() - until > 2500) return;
    navigator.vibrate?.(250);
    if (enabled) {
      if (context.current?.state === "running") chime(context.current);
      else fail(true);
    }
  }, [until, remaining, enabled]);
  return { enabled, failed, toggle, prepare };
}

export function RestTimer({
  draft,
  remaining,
  t,
  update,
  sound,
}: {
  draft: Draft;
  remaining: number;
  t: Translate;
  update: (patch: Partial<Draft>) => void;
  sound: ReturnType<typeof useRestSound>;
}) {
  const origin = draft.restFrom;
  const supported = typeof AudioContext !== "undefined";
  const running = remaining > 0;
  return (
    <div className={"rest-box " + (draft.until ? "rest-live" : "")}>
      {draft.until > 0 && (
        <>
          <div className="flex items-center justify-between gap-2">
            <div>
              <strong role="status">
                {running
                  ? t("Je rust nu", "Resting")
                  : t("Rust voorbij", "Rest over")}
              </strong>
              {origin && (
                <small className="block">
                  {draft.items[origin.index]?.name} · Set {origin.set + 1}
                </small>
              )}
            </div>
            <strong className="countdown" role="timer">
              {duration(remaining)}
            </strong>
          </div>
          <div className="flex flex-wrap gap-2">
            {running && (
              <button onClick={() => update({ until: draft.until + 15000 })}>
                +15 s
              </button>
            )}
            <button
              className="cta flex-1"
              onClick={() => update({ until: 0, restFrom: undefined })}
            >
              {running
                ? t("Rust stoppen", "End rest")
                : t("Verder", "Continue")}
            </button>
          </div>
        </>
      )}
      {supported ? (
        <div className="flex items-center flex-wrap gap-2">
          <button aria-pressed={sound.enabled} onClick={sound.toggle}>
            {sound.enabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            {sound.enabled
              ? t("Eindpiep aan", "Beep on")
              : t("Eindpiep uit", "Beep off")}
          </button>
          {sound.enabled && (
            <button onClick={() => sound.prepare(true)}>
              {t("Test piep", "Test beep")}
            </button>
          )}
          {sound.failed && sound.enabled && (
            <small role="alert">
              {t(
                "Geen geluid beschikbaar. Tik op Test piep.",
                "Sound unavailable. Tap Test beep.",
              )}
            </small>
          )}
        </div>
      ) : (
        <small>{t("Geluid niet ondersteund", "Sound not supported")}</small>
      )}
      {!draft.until && (
        <small>
          {t(
            "Bij nul stopt de rust vanzelf. Zet de eindpiep aan om hem te testen.",
            "Rest ends at zero. Turn the beep on to hear a sample.",
          )}
        </small>
      )}
    </div>
  );
}

export function RestSetting({
  seconds,
  t,
  change,
}: {
  seconds: number;
  t: Translate;
  change: (seconds: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div>
        <small>{t("Rust na elke set", "Rest after each set")}</small>
        <strong className="flex items-center gap-1">
          <Timer size={18} />
          {seconds ? duration(seconds) : t("Uit", "Off")}
        </strong>
      </div>
      <button
        disabled={!seconds}
        aria-label={t("15 seconden korter", "15 seconds shorter")}
        onClick={() => change(Math.max(0, seconds - 15))}
      >
        −15 s
      </button>
      <button
        disabled={seconds >= 3600}
        aria-label={t("15 seconden langer", "15 seconds longer")}
        onClick={() => change(Math.min(3600, seconds + 15))}
      >
        +15 s
      </button>
    </div>
  );
}
