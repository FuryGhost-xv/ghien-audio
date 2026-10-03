import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      '**/.next/**',
      '**/node_modules/**',
      'legacy/**',
      '.local/**',
      'storage/**',
      'work/**',
      'next-env.d.ts',
      '**/next-env.d.ts',
    ],
  },
  {
    settings: { next: { rootDir: 'apps/web/' } },
    rules: {
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      '@next/next/no-img-element': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
];
export default config;
