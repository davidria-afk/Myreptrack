import { expect, test } from "vitest";
import { checkAuth } from "../scripts/check-auth.mjs";

const url = "https://czykelxkloskilkpcjvr.supabase.co";
const key = "sb_publishable_fixture";
const settings = {
  disable_signup: true,
  external: { email: true, anonymous_users: false },
  mailer_autoconfirm: false,
};
test("release requires the correct project and a publishable key", async () => {
  for (const invalid of ["", "sb_secret_fixture", "invalid"]) {
    await expect(checkAuth(url, invalid)).rejects.toThrow(
      "public Supabase key",
    );
  }
  await expect(checkAuth("https://example.com", key)).rejects.toThrow(
    "MYREPTRACK",
  );
});
test("release checks Auth settings before building", async () => {
  const request = (overrides) => async () =>
    Response.json({ ...settings, ...overrides });
  await checkAuth(url, key, request({}));
  for (const unsafe of [
    { disable_signup: false },
    { mailer_autoconfirm: true },
    { external: { email: true, anonymous_users: true } },
  ]) {
    await expect(checkAuth(url, key, request(unsafe))).rejects.toThrow(
      "invite-only",
    );
  }
});
