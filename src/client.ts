import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const incomplete = Boolean(url) !== Boolean(key);
export const configured = !!(url || key);
export const callback = location.origin + import.meta.env.BASE_URL;
export const linkType = new URLSearchParams(location.hash.slice(1)).get("type");
export const failedLink = new URLSearchParams(location.hash.slice(1)).has(
  "error",
);
const client =
  url && key
    ? createClient(url, key, {
        auth: {
          storage: {
            getItem: (k) =>
              sessionStorage.getItem(k) ?? localStorage.getItem(k),
            setItem(k, v) {
              const keep = localStorage.remember === "yes";
              (keep ? sessionStorage : localStorage).removeItem(k);
              (keep ? localStorage : sessionStorage).setItem(k, v);
            },
            removeItem(k) {
              sessionStorage.removeItem(k);
              localStorage.removeItem(k);
            },
          },
        },
      })
    : null;
export function api() {
  if (!client) throw Error("Missing configuration");
  return client;
}
export type Translate = (nl: string, en: string) => string;
export type Member = { id: string; role: "admin" | "member"; blocked: boolean };
