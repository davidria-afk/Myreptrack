import { execFileSync, spawn } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { build, preview } from "vite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const env = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
);
const url = "http://127.0.0.1:54321";
assert.equal(env.API_URL, url);
const origin = "http://127.0.0.1:5185";
const app = origin + "/Myreptrack/";
const auth = { autoRefreshToken: false, persistSession: false };
const service = createClient(url, env.SERVICE_ROLE_KEY, { auth });
const client = () => createClient(url, env.ANON_KEY, { auth });
const random = crypto.randomUUID();
const password = crypto.randomUUID();
const ids = [];
const edge = spawn(
  "deno",
  [
    "eval",
    "--no-lock",
    "--node-modules-dir=manual",
    'import {accounts} from "./supabase/functions/accounts/handler.ts"; Deno.serve({hostname:"127.0.0.1",port:8799},accounts)',
  ],
  {
    env: {
      ...process.env,
      APP_URL: app,
      SUPABASE_URL: url,
      SUPABASE_SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY,
    },
    stdio: "inherit",
  },
);
const outDir = mkdtempSync(join(tmpdir(), "mrt-offline-"));
await build({
  build: { outDir },
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(url),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
      env.ANON_KEY,
    ),
  },
});
const server = await preview({
  build: { outDir },
  preview: { host: "127.0.0.1", port: 5185, strictPort: true },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
});
function ok({ data, error }) {
  if (error) throw Error(error.message);
  return data;
}
async function followEmail(email, type) {
  const mailbox = "http://127.0.0.1:54324/api/v1";
  const messages = await (await fetch(mailbox + "/messages")).json();
  const mail = messages.messages.find((m) =>
    m.To.some((to) => to.Address === email),
  );
  assert(mail, "Expected a message in local Mailpit");
  const content = await (await fetch(mailbox + "/message/" + mail.ID)).json();
  const link = content.HTML.match(
    /href="([^"]*\/verify\?[^"]*)"/,
  )?.[1]?.replaceAll("&amp;", "&");
  assert(link, "Missing verification link");
  const target = new URL(link);
  assert.equal(target.origin, url);
  assert.equal(target.searchParams.get("type"), type);
  const response = await fetch(target, { redirect: "manual" });
  const callback = new URL(response.headers.get("location"));
  assert(!callback.hash.includes("error"));
  assert(callback.hash.includes("access_token="));
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(app + callback.hash);
  const newPassword = crypto.randomUUID().slice(0, 8);
  const field = page.getByLabel(/Nieuw wachtwoord/);
  assert.equal(await field.getAttribute("minlength"), "8");
  await field.fill(newPassword);
  await page.getByRole("button", { name: "Wachtwoord instellen" }).click();
  await page.getByText("Start training").waitFor();
  await page.close();
  ok(await client().auth.signInWithPassword({ email, password: newPassword }));
  const replay = await fetch(target, { redirect: "manual" });
  assert(replay.headers.get("location")?.includes("error"));
  console.log(type, "password set and token replay rejected");
  return newPassword;
}
async function account(role) {
  const email = role + random + "@example.com";
  const { user } = ok(
    await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    }),
  );
  ids.push(user.id);
  ok(await service.from("members").insert({ id: user.id, role }));
  const db = client();
  ok(await db.auth.signInWithPassword({ email, password }));
  async function call(action, id, email) {
    const { session } = ok(await db.auth.getSession());
    return (
      await fetch("http://127.0.0.1:8799", {
        method: "POST",
        headers: { authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ action, id, email }),
      })
    ).status;
  }
  return { id: user.id, email, db, call };
}
try {
  const admin = await account("admin");
  const member = await account("member");
  const email = "invite" + random + "@example.com";
  assert((await client().auth.signUp({ email, password })).error);
  assert.equal(await member.call("promote", member.id), 403);
  assert.equal(await admin.call("invite", null, email), 200);
  const invited = ok(await admin.db.rpc("member_directory")).find(
    (row) => row.email === email,
  );
  assert(invited.pending);
  ids.push(invited.id);
  // Local Auth limits invitations to one per second.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.equal(await admin.call("invite", null, email), 200);
  await followEmail(email, "invite");
  ok(
    await client().auth.resetPasswordForEmail(admin.email, { redirectTo: app }),
  );
  const replacement = await followEmail(admin.email, "recovery");
  ok(
    await admin.db.auth.signInWithPassword({
      email: admin.email,
      password: replacement,
    }),
  );

  console.log("Registration disabled, invite created, member promotion denied");
  const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
  page.setDefaultTimeout(12000);
  await page.goto(app);
  await page.getByLabel("E-mail").fill(member.email);
  await page.getByLabel("Wachtwoord", { exact: true }).fill(password);
  await page.getByLabel("Aangemeld blijven").check();
  await page.getByRole("button", { name: "Aanmelden" }).click();
  await page.getByText("Start training").waitFor();
  await page.reload();
  await page.locator(".settings").click();
  await page.getByLabel("Naam").fill("Testlid");
  await page.getByText("Opslaan", { exact: true }).click();
  await page.getByText("Gelukt.").waitFor();
  assert.equal(
    ok(await member.db.from("profiles").select().single()).display_name,
    "Testlid",
  );
  assert.deepEqual(
    ok(await admin.db.from("profiles").select().eq("id", member.id)),
    [],
  );
  console.log("Mobile login, retained session and profile isolation passed");
  await page.locator('a[href="#exercises"]').click();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByText("Bench press", { exact: false }).first().waitFor();
  const shared = ok(
    await member.db
      .from("exercises")
      .select("id")
      .eq("name", "Bench press")
      .single(),
  );
  const photoPath = member.id + "/" + shared.id + ".jpg";
  const equipment = "equipment-photos";
  const ownPhotos = member.db.storage.from(equipment);
  const adminPhotos = admin.db.storage.from(equipment);
  async function attach(width, height, camera = false) {
    const base64 = await page.evaluate(
      ([w, h]) => {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        return canvas.toDataURL().split(",")[1];
      },
      [width, height],
    );
    const file = page.locator(
      camera
        ? 'input[capture="environment"]'
        : "input[type=file]:not([capture])",
    );
    await file.setInputFiles({
      name: "fixture.png",
      mimeType: "image/png",
      buffer: Buffer.from(base64, "base64"),
    });
    await page.getByText("Foto opgeslagen.").waitFor();
    await page.waitForFunction(
      ([w, h]) => {
        const img = document.querySelector("fieldset img");
        return img?.naturalWidth === w && img?.naturalHeight === h;
      },
      [width / 2, height / 2],
    );
  }
  await page.getByRole("button", { name: /Bench press/ }).click();
  await attach(1600, 800);
  const jpeg = ok(await ownPhotos.download(photoPath));
  assert.equal(jpeg.type, "image/jpeg");
  assert((await adminPhotos.download(photoPath)).error);
  assert((await adminPhotos.upload(photoPath, jpeg, { upsert: true })).error);
  await attach(800, 1600, true);
  assert.equal(ok(await ownPhotos.list(member.id)).length, 1);
  await page.reload();
  const bench = page.getByRole("button", { name: /Bench press/ });
  await bench.scrollIntoViewIfNeeded();
  await bench.locator("img").waitFor();
  await bench.click();
  page.once("dialog", (d) => d.accept());
  await click("Foto verwijderen");
  await page.getByText("Foto verwijderd.").waitFor();
  assert.equal(ok(await ownPhotos.list(member.id)).length, 0);
  await attach(1600, 800);
  await click("← Terug");
  console.log(
    "Private shared-exercise photo, resizing, replacement and removal passed",
  );
  await click("Nieuwe oefening");
  await page.getByLabel("Naam").fill("Test curl");
  await page.getByLabel("Spiergroep").selectOption("biceps");
  await page.getByLabel("Materiaal").fill("Cable");
  await click("Opslaan");
  await click("Favoriet");
  await page.getByLabel(/Privénotities/).fill("Stand 4");
  await click("Notities opslaan");
  await click("Bewerken");
  await page.getByLabel("Naam").fill("Test curl 2");
  await click("Opslaan");
  await page.getByRole("heading", { name: "Test curl 2" }).waitFor();
  await page.reload();
  await click("Favorieten");
  await page.getByRole("button", { name: /Test curl 2/ }).click();
  assert.equal(await page.getByLabel(/Privénotities/).inputValue(), "Stand 4");
  assert.deepEqual(
    ok(await admin.db.from("exercise_preferences").select()),
    [],
  );
  assert.deepEqual(
    ok(await admin.db.from("exercises").select().eq("owner_id", member.id)),
    [],
  );
  await click("Archiveren");
  await click("Archief");
  await page.getByRole("button", { name: /Test curl 2/ }).click();
  await click("Herstellen");
  await page.getByRole("button", { name: /Test curl 2/ }).waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.locator('nav a[href="#training"]').click();
  await click("Nieuw schema");
  await page.getByLabel("Schemanaam").fill("Testplan");
  for (const name of ["Bench press", "Test curl 2"]) {
    await page.getByRole("searchbox").fill(name);
    await page.getByRole("combobox").selectOption({ index: 1 });
    await click("Toevoegen");
  }
  await page.getByLabel("Sets", { exact: true }).last().fill("4");
  await page.getByLabel("Herhalingen", { exact: true }).last().fill("8");
  await page.getByLabel("Max. (optioneel)").last().fill("12");
  await page.getByLabel("Rust (sec.)").last().fill("45");
  await page.getByRole("button", { name: "Omhoog" }).last().click();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("Schema opslaan");
  await page.getByText("Schema opgeslagen.").waitFor();
  await page.reload();
  await page.getByRole("button", { name: /Testplan/ }).click();
  assert.match(
    await page.locator(".plans li").first().innerText(),
    /Test curl 2.*\n?4 × 8–12 · 45 s rust/s,
  );
  await click("Kopiëren");
  await page.getByRole("button", { name: "Verwijderen" }).first().click();
  await click("Schema opslaan");
  await page.getByText("Schema opgeslagen.").waitFor();
  await click("Bewerken");
  await page.getByLabel("Schemanaam").fill("Plan B");
  await click("Schema opslaan");
  await page.getByText("Schema opgeslagen.").waitFor();
  assert.equal(ok(await member.db.from("workout_plans").select()).length, 2);
  assert.equal(
    ok(await member.db.from("workout_plan_exercises").select()).length,
    3,
  );
  assert.deepEqual(ok(await admin.db.from("workout_plans").select()), []);
  assert.deepEqual(
    ok(await admin.db.from("workout_plan_exercises").select()),
    [],
  );
  await click("Training starten");
  await page.getByLabel("kg", { exact: true }).first().fill("32,5");
  await page.getByLabel("Herhalingen", { exact: true }).first().fill("9");
  await page.evaluate(() => {
    window.tones = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.tones++;
      return start.apply(this, args);
    };
  });
  await click("Eindpiep uit");
  await page.waitForFunction(() => window.tones === 1);
  await click("Test piep");
  await page.waitForFunction(() => window.tones === 2);
  await click("Set 1 klaar · start 1:30 rust");
  await page.getByText("Je rust nu").waitFor();
  await click("+15 s");
  assert.match(await page.getByRole("timer").innerText(), /1:4[0-5]/);
  await click("✓ Set 1 · Bewerken");
  assert.equal(await page.getByRole("timer").count(), 0);
  await click("Set 1 klaar · start 1:30 rust");
  await page.getByText("Bewaard op dit toestel", { exact: true }).waitFor();
  await click("Rust stoppen");
  assert.equal(await page.evaluate(() => window.tones), 2);
  await page.getByText("Bewaard op dit toestel", { exact: true }).waitFor();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  await page
    .getByRole("button", { name: "✓ Set 1 · Bewerken", pressed: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Eindpiep aan", pressed: true })
    .waitFor();
  assert.equal(
    await page.getByLabel("kg", { exact: true }).first().inputValue(),
    "32,5",
  );
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );

  await page.getByLabel("kg", { exact: true }).nth(1).fill("33");
  await click("Set 2 klaar · start 1:30 rust");
  await page.getByText("Je rust nu").waitFor();
  await page.clock.setFixedTime(new Date(Date.now() + 91000));
  await page.getByText("Rust voorbij").waitFor();
  await click("Verder");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /Afronden/ }).click();
  await page.getByText("Training voltooid").waitFor();
  assert.equal(ok(await member.db.from("workout_sessions").select()).length, 0);
  await page.context().setOffline(false);
  await page
    .getByText("Trainingen gesynchroniseerd", { exact: true })
    .waitFor();
  const sessions = ok(await member.db.from("workout_sessions").select());
  assert.equal(sessions.length, 1);
  assert.deepEqual(sessions[0].items[0].sets, [
    { kg: 32.5, reps: 9 },
    { kg: 33, reps: 10 },
  ]);
  assert.deepEqual(ok(await admin.db.from("workout_sessions").select()), []);
  await click("Terug");
  await page.getByRole("button", { name: /Herhaal · Plan B/ }).click();
  assert.equal(
    await page.getByLabel("kg", { exact: true }).first().inputValue(),
    "32.5",
  );
  page.once("dialog", (d) => d.accept());
  await click("Training weggooien");
  await click("Vrije training");
  await page.getByRole("combobox").selectOption({ index: 1 });
  await click("Toevoegen");
  await click("+ Set");
  await page.getByText("Bewaard op dit toestel", { exact: true }).waitFor();
  page.once("dialog", (d) => d.accept());
  await click("Training weggooien");
  const path = member.id + "/sample.png";
  const bucket = "progress-photos";
  ok(
    await member.db.storage
      .from(bucket)
      .upload(path, new Uint8Array([1, 2]), { contentType: "image/png" }),
  );
  try {
    ok(await member.db.storage.from(bucket).download(path));
    assert((await admin.db.storage.from(bucket).download(path)).error);
    assert.equal(await admin.call("block", member.id), 200);
    assert.deepEqual(ok(await member.db.from("profiles").select()), []);
    assert((await member.db.storage.from(bucket).download(path)).error);
    assert.equal(await admin.call("unblock", member.id), 200);
  } finally {
    await service.storage.from(bucket).remove([path]);
  }
  assert.equal(await member.call("delete", member.id), 200);
  assert.equal(
    ok(await service.storage.from(equipment).list(member.id)).length,
    0,
  );
  ids.splice(ids.indexOf(member.id), 1);
  assert.equal(await admin.call("promote", invited.id), 200);
  assert.equal(
    ok(await admin.db.rpc("member_directory")).find(
      (row) => row.id === invited.id,
    ).role,
    "admin",
  );
  console.log("Promotion and resend passed");
  console.log("Private storage, blocking, unblocking and self deletion passed");
} catch (error) {
  if (process.env.GITHUB_ACTIONS) {
    const location = error.stack?.match(/local\.mjs:\d+/)?.[0];
    console.error(`::error::Account check failed at ${location}`);
  }
  throw error;
} finally {
  for (const id of ids) {
    await service.from("members").update({ role: "member" }).eq("id", id);
    await service.auth.admin.deleteUser(id);
  }
  await browser.close();
  await server.httpServer.close();
  edge.kill();
}
