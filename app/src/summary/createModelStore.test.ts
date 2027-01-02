import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { type Download, type ModelDeps, createModelStore } from "./createModelStore.ts";

function setUp(t: TestContext, change: Partial<ModelDeps> = {}) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const phone = { free: 20e9, path: null as string | null, download: null as Download | null, started: 0, removed: 0 };
  const store = createModelStore({
    specs: () => ({ androidVersion: 33, chips: ["arm64-v8a"], ramBytes: 3.7e9, freeBytes: phone.free }),
    modelPath: () => phone.path,
    startDownload() {
      phone.started += 1;
      phone.download = { status: "running", reason: 0, bytes: 0 };
    },
    readDownload: () => phone.download,
    removeDownload() {
      phone.removed += 1;
      phone.download = null;
    },
    async finishDownload() {
      phone.download = null;
      phone.path = "/model";
      return true;
    },
    removeModel() {
      phone.path = null;
    },
    ...change,
  });
  store.subscribe(() => {});
  const settle = async () => {
    t.mock.timers.tick(1000);
    await new Promise(setImmediate);
    return store.read();
  };
  return { phone, store, settle };
}

test("A download is followed, checked and then ready, and can be deleted", async (t) => {
  const { phone, store, settle } = setUp(t);
  store.download("title");
  phone.download!.bytes = 524_807_840;
  assert.deepEqual(await settle(), { kind: "downloading", ratio: 0.5, isWaiting: false });
  phone.download!.status = "waiting";
  assert.deepEqual(await settle(), { kind: "downloading", ratio: 0.5, isWaiting: true });
  phone.download!.status = "downloaded";
  assert.deepEqual(await settle(), { kind: "ready" });
  store.remove();
  assert.equal(store.read().kind, "absent");
});

test("Nothing is downloaded when the phone falls short", (t) => {
  const { phone, store } = setUp(t);
  phone.free = 1e9;
  store.download("title");
  const state = store.read();
  assert.equal(phone.started, 0);
  assert.ok(state.kind === "absent" && state.shortfalls[0].kind === "storage");
});

test("The download stops and is deleted when storage runs low or it fails", async (t) => {
  const { phone, store, settle } = setUp(t);
  const failureOf = async () => {
    const state = await settle();
    assert.equal(phone.download, null);
    return state.kind === "absent" && state.failure;
  };
  store.download("title");
  phone.free = 1e8;
  assert.equal(await failureOf(), "storage");
  assert.equal(await failureOf(), "storage");
  phone.free = 20e9;
  for (const [reason, failure] of [[1006, "storage"], [404, "download"]] as const) {
    store.download("title");
    phone.download = { status: "failed", reason, bytes: 5 };
    assert.equal(await failureOf(), failure);
  }
});

test("A damaged file is deleted", async (t) => {
  const { phone, store, settle } = setUp(t, { finishDownload: async () => false });
  store.download("title");
  phone.download!.status = "downloaded";
  const state = await settle();
  assert.ok(state.kind === "absent" && state.failure === "damaged");
  assert.equal(phone.removed, 1);
});
