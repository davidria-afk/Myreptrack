import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test, expect, beforeAll, afterAll } from "vitest";

const db = new PGlite();
const [a, b, admin, outsider] = [1, 2, 3, 4].map(
  (n) => "00000000-0000-4000-8000-00000000000" + n,
);
const rows = async (sql) => (await db.query(sql)).rows;
async function login(id) {
  await db.exec(
    "reset role; set role authenticated; set request.uid='" + id + "'",
  );
}
beforeAll(async () => {
  await db.exec(`
 create role authenticated; create role anon; create role service_role;
 create schema auth; create schema storage;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$ select current_setting('request.uid')::uuid $$;
 create table storage.buckets(id text,name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema auth,storage to authenticated;
 grant select,update,insert,delete on storage.objects to authenticated;
 `);
  await db.exec(
    readFileSync("supabase/migrations/20261214000100_accounts.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/20261214000200_admin_guard.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/20261218000100_exercises.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/20261221000100_plans.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/20261222000100_sessions.sql", "utf8"),
  );
  for (const id of [a, b, admin, outsider]) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    if (id !== outsider)
      await db.query("insert into members(id,role) values($1,$2)", [
        id,
        id === admin ? "admin" : "member",
      ]);
  }
  await db.exec(
    "insert into storage.objects values ('progress-photos','" +
      a +
      "/private.jpg')",
  );
}, 60000);
afterAll(() => db.close());
test("private exercises and preferences stay private, shared rows are immutable", async () => {
  await login(a);
  const [{ id }] = await rows(
    "insert into exercises(name,muscle,equipment,weight_mode) values ('Curl','biceps','Cable','total') returning id",
  );
  await db.exec(
    "insert into exercise_preferences(exercise_id,notes) select id,'private' from exercises",
  );
  expect(await rows("update exercises set archived=true returning id")).toEqual(
    [{ id }],
  );
  for (const user of [b, admin]) {
    await login(user);
    expect(await rows("select * from exercises")).toHaveLength(20);
    expect(await rows("select * from exercise_preferences")).toEqual([]);
    expect(await rows("update exercises set name='x' returning id")).toEqual(
      [],
    );
    await expect(
      rows(
        "insert into exercise_preferences(exercise_id) values ('" + id + "')",
      ),
    ).rejects.toThrow();
  }
  await login(outsider);
  expect(await rows("select * from exercises")).toEqual([]);
});
test("member can update own profile only and cannot elevate privileges", async () => {
  await login(a);
  expect(await rows("update profiles set age=30 returning id")).toEqual([
    { id: a },
  ]);
  expect(await rows("select * from member_directory()")).toEqual([]);
  await expect(rows("update members set role='admin'")).rejects.toThrow();
  await expect(
    rows("insert into members(id) values('" + outsider + "')"),
  ).rejects.toThrow();
});
test.each([b, admin])(
  "private rows and object paths are isolated for %s",
  async (id) => {
    await login(id);
    expect(await rows("select id from profiles")).toEqual([{ id }]);
    expect(await rows("select * from storage.objects")).toEqual([]);
    expect(await rows("delete from storage.objects returning name")).toEqual(
      [],
    );
    await expect(
      rows(
        "insert into storage.objects values ('equipment-photos','" + a + "/x')",
      ),
    ).rejects.toThrow();
    if (id === admin)
      expect(await rows("select * from member_directory()")).toHaveLength(3);
  },
);
test("uninvited user has no profile or storage access", async () => {
  await login(outsider);
  expect(await rows("select * from profiles")).toEqual([]);
  await expect(
    rows(
      "insert into storage.objects values ('progress-photos','" +
        outsider +
        "/x')",
    ),
  ).rejects.toThrow();
});
test("plans enforce ownership, atomic edits, valid targets and revision checks", async () => {
  await login(a);
  const [{ id }] = await rows(
    "insert into exercises(name,muscle,equipment,weight_mode) values ('Press','chest','Cable','total') returning id",
  );
  const item = {
    exercise_id: id,
    target_sets: 3,
    reps_min: 8,
    reps_max: 12,
    rest_seconds: 60,
  };
  const save = async (plan, rev = null, items = [item]) =>
    (
      await db.query("select save_plan($1,$2,'A','',$3) as rev", [
        plan,
        rev,
        JSON.stringify(items),
      ])
    ).rows[0].rev;
  const rev = await save(a);
  await expect(
    save(a, rev, [item, { ...item, reps_max: 5 }]),
  ).rejects.toThrow();
  expect(await rows("select position from workout_plan_exercises")).toEqual([
    { position: 1 },
  ]);
  const next = await save(a, rev, [item, item]);
  await expect(save(a, rev)).rejects.toThrow("Plan changed");
  for (const user of [admin, b, outsider]) {
    await login(user);
    expect(await rows("select * from workout_sessions")).toEqual([]);
    expect(await rows("select * from workout_plans")).toEqual([]);
    expect(await rows("select * from workout_plan_exercises")).toEqual([]);
    await expect(save(a, next)).rejects.toThrow();
    await expect(save(user)).rejects.toThrow();
    await expect(rows("delete from workout_plan_exercises")).rejects.toThrow();
  }
});
test("sessions are private, immutable and safe to replay", async () => {
  await login(a);
  const item = {
    exercise_id: a,
    name: "Press",
    mode: "total",
    sets: [{ kg: 45, reps: 8 }],
  };
  const send = (owner, items) =>
    db.query(
      "insert into workout_sessions(owner_id,id,name,started_at,finished_at,items) values($1,$2,'A',now(),now(),$3) on conflict(owner_id,id) do nothing returning id",
      [owner, a, JSON.stringify(items)],
    );
  await expect(send(a, [])).rejects.toThrow();
  await expect(
    send(a, [{ ...item, sets: [{ kg: 2, reps: 0 }] }]),
  ).rejects.toThrow();
  expect((await send(a, [item])).rows).toHaveLength(1);
  expect((await send(a, [item])).rows).toHaveLength(0);
  await expect(rows("delete from workout_sessions")).rejects.toThrow();
  for (const user of [admin, b, outsider]) {
    await login(user);
    expect(await rows("select * from workout_sessions")).toEqual([]);
    await expect(send(a, [item])).rejects.toThrow();
  }
});
test("block revokes access even with existing session", async () => {
  await login(a);
  expect(await rows("select * from storage.objects")).toHaveLength(1);
  await db.exec(
    "reset role; update members set blocked=true where id='" + a + "'",
  );
  await login(a);
  expect(await rows("select * from profiles")).toEqual([]);
  expect(await rows("select * from workout_sessions")).toEqual([]);
  expect(await rows("select * from workout_plans")).toEqual([]);
  expect(await rows("select * from storage.objects")).toEqual([]);
});
test("last administrator cannot leave until another admin exists", async () => {
  await db.exec("reset role");
  await expect(
    rows("delete from members where id='" + admin + "'"),
  ).rejects.toThrow("Another active administrator");
  await db.exec("update members set role='admin' where id='" + b + "'");
  expect(
    await rows("delete from members where id='" + admin + "' returning id"),
  ).toEqual([{ id: admin }]);
});
