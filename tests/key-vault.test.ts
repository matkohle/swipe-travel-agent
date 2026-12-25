import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { DELETE, GET, PUT } from "@/app/api/key-vault/route";
import { buildSessionSetCookieHeader, createSessionToken } from "@/lib/auth/session";
import { planSync } from "@/lib/vault/keySync";
import { open, recordName, seal } from "@/lib/vault/seal";

const SECRET = "test-secret-that-is-long-enough-0001";
const KEY = "made-up-gemini-key-123456";
const ENV: Record<string, string> = {
  AUTH_SECRET: "test-auth-secret",
  GOOGLE_CLIENT_ID: "test.apps.googleusercontent.com",
  KEY_VAULT_SECRET: SECRET,
  KV_REST_API_URL: "https://database.test",
  KV_REST_API_TOKEN: "database-token",
};
const envBefore = { ...process.env };

const records = new Map<string, string>();
let requests: Array<{ url: string; body: string }> = [];
let isDown = false;
let logged: string[] = [];

beforeEach(() => {
  Object.assign(process.env, ENV);
  records.clear();
  requests = [];
  isDown = false;
  logged = [];
  mock.method(console, "error", (...parts: unknown[]) => logged.push(parts.map(String).join(" ")));
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    requests.push({ url, body: String(init.body) });
    if (isDown) throw new Error(`connection lost, sent ${init.body}`);
    const [command, name, value, ...options] = JSON.parse(String(init.body)) as string[];
    if (command === "GETEX") return Response.json({ result: records.get(name) ?? null });
    if (options.includes("XX") && !records.has(name)) return Response.json({ result: null });
    records.set(name, value);
    return Response.json({ result: "OK" });
  });
});

afterEach(() => {
  mock.restoreAll();
  for (const name of Object.keys(ENV)) {
    if (envBefore[name] === undefined) delete process.env[name];
    else process.env[name] = envBefore[name];
  }
});

function call(method: string, who: string | null, body?: unknown): Request {
  const headers = new Headers();
  if (who) {
    const token = createSessionToken({
      id: who,
      email: `${who}@example.test`,
      name: who,
      emailVerified: true,
      authMethod: "gis",
    });
    headers.set("cookie", buildSessionSetCookieHeader(token).split(";")[0]);
  }
  return new Request("https://drift.test/api/key-vault", {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}
const read = async (who: string) => (await GET(call("GET", who))).json();
const save = (who: string, key: string, base: string | null) =>
  PUT(call("PUT", who, { keys: { geminiApiKey: key }, base }));

describe("sealing", () => {
  test("gives the text back and never looks the same twice", () => {
    const sealed = seal(SECRET, "a", KEY);
    assert.equal(open(SECRET, "a", sealed), KEY);
    assert.notEqual(seal(SECRET, "a", KEY), sealed);
    assert.ok(!sealed.includes(KEY));
  });

  test("does not open for another account, another secret or after a change", () => {
    const sealed = seal(SECRET, "a", KEY);
    assert.equal(open(SECRET, "b", sealed), null);
    assert.equal(open(`${SECRET}x`, "a", sealed), null);
    const at = 20;
    const changed = sealed.slice(0, at) + (sealed[at] === "A" ? "B" : "A") + sealed.slice(at + 1);
    assert.equal(open(SECRET, "a", changed), null);
    for (const junk of ["", "v1.", "v1.abc", "v2." + sealed.slice(3), `${sealed}.x`]) {
      assert.equal(open(SECRET, "a", junk), null);
    }
  });

  test("the name of a record does not show whose it is", () => {
    assert.ok(!recordName(SECRET, "anna").includes("anna"));
    assert.notEqual(recordName(SECRET, "anna"), recordName(SECRET, "ben"));
  });
});

describe("/api/key-vault", () => {
  test("needs a sign-in for everything", async () => {
    for (const [handler, method] of [[GET, "GET"], [PUT, "PUT"], [DELETE, "DELETE"]] as const) {
      const response = await handler(call(method, null, method === "PUT" ? {} : undefined));
      assert.equal(response.status, 401);
    }
    assert.equal(requests.length, 0);
  });

  test("gives stored keys to the same account only", async () => {
    assert.deepEqual(await read("anna"), { state: "none" });
    assert.equal((await save("anna", KEY, null)).status, 200);
    assert.equal((await read("anna")).keys.geminiApiKey, KEY);
    assert.deepEqual(await read("ben"), { state: "none" });
  });

  test("the database never sees a key, a name or an address", async () => {
    await save("anna", KEY, null);
    await read("anna");
    const everything = JSON.stringify([...records, requests]);
    for (const secret of [KEY, "anna", "example.test", SECRET]) {
      assert.ok(!everything.includes(secret), secret);
    }
    assert.ok(requests.every(({ url }) => url === ENV.KV_REST_API_URL));
  });

  test("an older device does not overwrite newer keys", async () => {
    const first = await (await save("anna", "first-key", null)).json();
    await save("anna", "second-key", first.version);
    const late = await save("anna", "late-key", first.version);
    assert.equal(late.status, 409);
    assert.equal((await late.json()).keys.geminiApiKey, "second-key");
    assert.equal((await read("anna")).keys.geminiApiKey, "second-key");
  });

  test("deleting removes the keys and is remembered without them", async () => {
    await save("anna", KEY, null);
    assert.deepEqual(await (await DELETE(call("DELETE", "anna"))).json(), { state: "deleted" });
    assert.deepEqual(await read("anna"), { state: "deleted" });
    const [[name, sealed]] = [...records];
    assert.equal(open(SECRET, name, sealed), '{"state":"deleted"}');
    assert.equal((await save("anna", KEY, null)).status, 200);
  });

  test("deleting leaves nothing behind for somebody who never stored a key", async () => {
    assert.deepEqual(await (await DELETE(call("DELETE", "ben"))).json(), { state: "none" });
    assert.equal(records.size, 0);
  });

  test("is off unless everything is set up", async () => {
    for (const name of ["KEY_VAULT_SECRET", "KV_REST_API_URL", "KV_REST_API_TOKEN", "GOOGLE_CLIENT_ID"]) {
      const value = process.env[name];
      const publicId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
      delete process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
      delete process.env[name];
      assert.deepEqual(await read("anna"), { state: "unavailable" }, name);
      assert.equal((await (await save("anna", KEY, null)).json()).state, "unavailable");
      process.env[name] = value;
      if (publicId) process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = publicId;
    }
    process.env.KEY_VAULT_SECRET = "short";
    assert.deepEqual(await read("anna"), { state: "unavailable" });
    assert.equal(requests.length, 0);
  });

  test("a changed secret means storing the keys again, not an error", async () => {
    await save("anna", KEY, null);
    process.env.KEY_VAULT_SECRET = `${SECRET}-new`;
    assert.deepEqual(await read("anna"), { state: "none" });
  });

  test("neither an error nor the log shows a key", async () => {
    isDown = true;
    const down = await save("anna", KEY, null);
    assert.equal(down.status, 503);
    const odd = [
      await PUT(call("PUT", "anna", { keys: { geminiApiKey: KEY, other: KEY }, base: null })),
      await PUT(call("PUT", "anna", { keys: { geminiApiKey: KEY.repeat(400) }, base: null })),
      await PUT(call("PUT", "anna", `{"keys": "${KEY}`)),
    ];
    assert.deepEqual(odd.map(({ status }) => status), [400, 400, 400]);
    const texts = await Promise.all([down, ...odd].map((response) => response.text()));
    assert.ok(logged.length > 0);
    assert.ok(![...texts, ...logged].join().includes(KEY));
  });
});

describe("bringing the keys of a device and the account together", () => {
  const saved = (version: string, geminiApiKey: string) =>
    ({ state: "saved", version, keys: { geminiApiKey } }) as const;

  test("a new device takes the keys of the account", () => {
    assert.deepEqual(planSync(saved("1", "a"), {}, null), {
      keys: { geminiApiKey: "a" },
      mark: { version: "1", isDirty: false },
      shouldUpload: false,
    });
  });

  test("a key that only this device had is added to the account", () => {
    const plan = planSync(saved("1", "a"), { geminiApiKey: "old", deepseekApiKey: "d" }, null);
    assert.deepEqual(plan.keys, { geminiApiKey: "a", deepseekApiKey: "d" });
    assert.equal(plan.shouldUpload, true);
  });

  test("a change made without a connection is sent later", () => {
    const plan = planSync(saved("1", "a"), { geminiApiKey: "b" }, { version: "1", isDirty: true });
    assert.deepEqual([plan.keys.geminiApiKey, plan.shouldUpload], ["b", true]);
  });

  test("keys cleared without a connection do not come back", () => {
    const plan = planSync(saved("1", "a"), {}, { version: "1", isDirty: true });
    assert.deepEqual([plan.keys, plan.shouldUpload], [{}, true]);
  });

  test("a newer change of another device wins", () => {
    const plan = planSync(saved("2", "new"), { geminiApiKey: "b" }, { version: "1", isDirty: true });
    assert.deepEqual([plan.keys.geminiApiKey, plan.shouldUpload], ["new", false]);
  });

  test("deleted in the account means deleted here, unless the keys were only here", () => {
    const mark = { version: "1", isDirty: false };
    assert.deepEqual(planSync({ state: "deleted" }, { geminiApiKey: "a" }, mark).keys, {});
    assert.deepEqual(planSync({ state: "deleted" }, { geminiApiKey: "a" }, null).keys, {
      geminiApiKey: "a",
    });
  });

  test("a server without a database or an expired record takes no key away", () => {
    const local = { geminiApiKey: "a" };
    const mark = { version: "1", isDirty: false };
    assert.deepEqual(planSync({ state: "unavailable" }, local, mark), {
      keys: local,
      mark,
      shouldUpload: false,
    });
    assert.deepEqual(planSync({ state: "none" }, local, mark).keys, local);
  });
});
