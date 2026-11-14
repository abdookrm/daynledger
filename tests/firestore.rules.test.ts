import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";

const emulatorAddress = process.env.FIRESTORE_EMULATOR_HOST;
const rulesSuite = emulatorAddress ? describe : describe.skip;
let testEnvironment: RulesTestEnvironment;

rulesSuite("Firestore owner-only rules", () => {
  beforeAll(async () => {
    const [host, portText] = (emulatorAddress ?? "127.0.0.1:8080").split(":");
    testEnvironment = await initializeTestEnvironment({
      projectId: "demo-daynledger-rules",
      firestore: {
        host,
        port: Number(portText),
        rules: readFileSync("firestore.rules", "utf8"),
      },
    });
  });

  afterAll(async () => {
    await testEnvironment?.cleanup();
  });

  it("allows a signed-in user to read and write their own primary ledger", async () => {
    const db = testEnvironment.authenticatedContext("owner-1").firestore();
    const reference = doc(db, "users", "owner-1", "ledgers", "primary");
    await assertSucceeds(setDoc(reference, { schemaVersion: 1, updatedAt: 1, data: { people: [], entries: [] } }));
    await assertSucceeds(getDoc(reference));
  });

  it("denies an authenticated user access to another account's ledger", async () => {
    const db = testEnvironment.authenticatedContext("owner-1").firestore();
    await assertFails(getDoc(doc(db, "users", "owner-2", "ledgers", "primary")));
    await assertFails(setDoc(doc(db, "users", "owner-2", "ledgers", "primary"), { schemaVersion: 1, updatedAt: 1, data: { people: [], entries: [] } }));
  });

  it("denies unauthenticated access and non-primary ledger documents", async () => {
    const anonymousDb = testEnvironment.unauthenticatedContext().firestore();
    const userDb = testEnvironment.authenticatedContext("owner-1").firestore();
    await assertFails(getDoc(doc(anonymousDb, "users", "owner-1", "ledgers", "primary")));
    await assertFails(setDoc(doc(userDb, "users", "owner-1", "ledgers", "other"), { schemaVersion: 1, updatedAt: 1, data: { people: [], entries: [] } }));
    await assertFails(getDoc(doc(userDb, "other", "owner-1")));
  });
});

it("defines a local emulator-only test suite", () => {
  expect(typeof rulesSuite).toBe("function");
});
