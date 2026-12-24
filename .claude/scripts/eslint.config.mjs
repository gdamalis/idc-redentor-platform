import js from "@eslint/js";
import globals from "globals";

// Plain Node.js ESM flat config for `.claude/scripts/**/*.mjs` (ICR-190).
// Keeps React, JSX, TypeScript, and Next.js plugins out of root automation scripts.
const eslintConfig = [
  {
    ...js.configs.recommended,
    files: ["**/*.mjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.nodeBuiltin,
      },
    },
  },
];

export default eslintConfig;
