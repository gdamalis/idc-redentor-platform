import { eslintBase } from "@idcr/config/eslint.base.mjs";

const eslintConfig = [
  ...eslintBase,
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          // Any arity: a bare client.db() resolves an unasserted name, and
          // client.db("website") hardcodes a production database name that is
          // wrong on staging. Both go through the asserted accessors instead.
          selector: "CallExpression[callee.property.name='db']",
          message:
            "client.db() is banned in apps/admin — use getAdminDb() or getContentDb() from src/service/database.service.ts, which assert the URI-resolved database name. Never hardcode a database name.",
        },
      ],
    },
  },
  {
    files: ["public/sw.js"],
    languageOptions: {
      globals: {
        self: "readonly",
        caches: "readonly",
        clients: "readonly",
        fetch: "readonly",
        Request: "readonly",
        Response: "readonly",
        Headers: "readonly",
        URL: "readonly",
      },
    },
  },
];

export default eslintConfig;
