import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { handleHook } from "./antigravity-review.mjs";

test("disabled configuration stops cached submit and stop invocations before snapshot or review", (context) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "nks-disabled-hook-")));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, ".codex"));
  writeFileSync(join(root, ".codex", "hooks.json"), JSON.stringify({ hooks: {} }));
  const options = { root, review() { assert.fail("Disabled hook must never call review"); } };
  const input = { cwd: root, session_id: "session", turn_id: "turn" };
  assert.deepEqual(handleHook({ ...input, hook_event_name: "UserPromptSubmit", prompt: "Fix code" }, options), {});
  assert.deepEqual(handleHook({ ...input, hook_event_name: "Stop" }, options), {});
});

test("Antigravity reviews only eligible changes from the current turn and reports back once", (context) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "nks-review-test-")));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: "ignore" });
  const write = (path, content) => writeFileSync(join(root, path), content);
  git("init", "-q");
  mkdirSync(join(root, "scripts"));
  write("scripts/example.js", "export const count = 1;\n");
  git("add", "--", "scripts/example.js");
  git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgSign=false", "commit", "-qm", "Initial test state");
  write("scripts/old-change.js", "export const unrelated = true;\n");
  write("scripts/example.js", "export const count = 2;\r\n");

  const input = { cwd: root, session_id: "session-for-test", turn_id: "this-turn" };
  const submit = { ...input, hook_event_name: "UserPromptSubmit", prompt: "Fix the example" };
  const stop = { ...input, hook_event_name: "Stop", stop_hook_active: false };
  const patches = [];
  const options = {
    root,
    review(_root, patch) {
      patches.push(patch);
      return "Không thấy lỗi.";
    },
  };

  assert.deepEqual(handleHook(submit, options), {});
  write("scripts/example.js", "export const count = 3;\r\n");
  write("scripts/new.js", "export const newValue = 1;\n");
  write(".env", "PASSWORD=non-production-test-fixture\n");
  write("scripts/private.js", 'const password = "non-production-test-fixture";\n');
  const response = handleHook(stop, options);
  assert.equal(response.decision, "block");
  assert.equal(patches.length, 1);
  assert.match(patches[0], /-export const count = 2;/);
  assert.match(patches[0], /\+export const count = 3;/);
  assert.match(patches[0], /\+export const newValue = 1;/);
  assert.doesNotMatch(patches[0], /unrelated|count = 1|non-production-test-fixture|private\.js/);
  const reportPath = /tmp\/antigravity-review\/[^ ]+\.md/.exec(response.reason)[0];
  assert.equal(readFileSync(join(root, reportPath), "utf8"), "Không thấy lỗi.\n");
  assert.deepEqual(handleHook(stop, options), {});
  assert.deepEqual(handleHook({ ...submit, prompt: response.reason }, options), {});
  assert.deepEqual(handleHook({ ...stop, stop_hook_active: true }, options), {});
  assert.deepEqual(handleHook({ ...submit, prompt: "Fix the example\n[skip-antigravity]" }, options), {});
  assert.deepEqual(handleHook(stop, options), {});
  assert.equal(patches.length, 1);
});
