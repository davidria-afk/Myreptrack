import { pathToFileURL } from "node:url";

export async function checkAuth(url, key, request = fetch) {
  if (
    url !== "https://czykelxkloskilkpcjvr.supabase.co" ||
    !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key ?? "")
  ) {
    throw Error("Expected the MYREPTRACK project and a public Supabase key");
  }
  const response = await request(url + "/auth/v1/settings", {
    headers: { apikey: key },
    redirect: "error",
  });
  if (!response.ok) throw Error("Supabase Auth settings unavailable");
  const config = await response.json();
  if (
    config.disable_signup !== true ||
    config.external?.email !== true ||
    config.external?.anonymous_users === true ||
    config.mailer_autoconfirm !== false
  ) {
    throw Error("Verify invite-only email authentication before publishing");
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await checkAuth(
    process.env.VITE_SUPABASE_URL,
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  );
}
