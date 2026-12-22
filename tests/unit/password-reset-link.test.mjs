import assert from "node:assert/strict";
import test from "node:test";
import { resolvePasswordResetBaseUrl } from "../../api/_lib/security.js";

const ATTACKER = {
  headers: {
    origin: "https://atacante.example",
    host: "atacante.example",
    "x-forwarded-host": "atacante.example",
    "x-forwarded-proto": "https",
  },
};
const LOCAL = { headers: { origin: "http://localhost:5173" } };

function withEnv(values, run) {
  const keys = ["NODE_ENV", "VERCEL", "USER_PASSWORD_RESET_BASE_URL"];
  const previous = keys.map((key) => [key, process.env[key]]);
  keys.forEach((key) => delete process.env[key]);
  Object.assign(process.env, values);
  try {
    run();
  } finally {
    previous.forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
}

test("el enlace usa la direccion configurada e ignora las cabeceras", () => {
  withEnv({ NODE_ENV: "production", USER_PASSWORD_RESET_BASE_URL: "https://tienda.example/" }, () => {
    assert.equal(resolvePasswordResetBaseUrl(ATTACKER), "https://tienda.example");
  });
});

test("desplegada y sin configurar no genera direccion", () => {
  for (const env of [{ NODE_ENV: "production" }, { VERCEL: "1" }]) {
    withEnv(env, () => {
      assert.equal(resolvePasswordResetBaseUrl(ATTACKER), "");
      assert.equal(resolvePasswordResetBaseUrl(LOCAL), "");
    });
  }
});

test("en desarrollo solo admite un origen local", () => {
  withEnv({ NODE_ENV: "development" }, () => {
    assert.equal(resolvePasswordResetBaseUrl(LOCAL), "http://localhost:5173");
    assert.equal(resolvePasswordResetBaseUrl(ATTACKER), "");
  });
});
