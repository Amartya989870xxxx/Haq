import assert from "node:assert/strict";
import { test } from "node:test";
import { failureOf } from "./problem.ts";

test("each refusal has its own message, and anything unexpected gets the usual one", async () => {
  const told = async (kind, body) => failureOf(kind, typeof body === "string" ? new Response(body) : Response.json(body));
  for (const [code, answer, voice] of [["too_fast", "tooFast", "tooFast"], ["used_up", "usedUp", "voiceUsedUp"], ["unavailable", "unavailable", "voiceUnavailable"], ["failed", "answerFailed", "speechFailed"], ["toString", "answerFailed", "speechFailed"], [null, "answerFailed", "speechFailed"]]) {
    assert.deepEqual([await told("answer", { error: code }), await told("voice", { error: code })], [answer, voice], String(code));
  }
  for (const body of ["<html>", "null", ""]) assert.equal(await told("answer", body), "answerFailed");
});
