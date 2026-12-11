import { eslintBase } from "@idcr/config/eslint.base.mjs";

const eslintConfig = [
  ...eslintBase,
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["src/components/ui/motion/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "framer-motion",
              message:
                "Import m, AnimatePresence and useReducedMotion from @src/components/ui/motion and wrap the tree in <MotionScope> (see docs/architecture/bundle-size.md).",
            },
          ],
          patterns: [
            {
              group: ["framer-motion/*"],
              message:
                "Import m, AnimatePresence and useReducedMotion from @src/components/ui/motion and wrap the tree in <MotionScope> (see docs/architecture/bundle-size.md).",
            },
          ],
        },
      ],
    },
  },
  {
    ignores: [
      "scripts/**/*.js",
      "src/**/__generated",
      ".next/**",
      "node_modules/**",
      ".claude/**",
      "coverage/**",
    ],
  },
];

export default eslintConfig;
