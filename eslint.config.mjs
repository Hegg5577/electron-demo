/*
 * @Author: 贺蒙召
 * @Date: 2026-02-28 14:01:08
 * @LastEditors: 贺蒙召
 * @LastEditTime: 2026-02-28 16:23:08
 * @Description:
 */
import { defineConfig } from 'eslint/config'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'

export default defineConfig(
  { ignores: ['**/node_modules', '**/dist', '**/out'] },
  tseslint.configs.recommended,
  eslintPluginReact.configs.flat.recommended,
  eslintPluginReact.configs.flat['jsx-runtime'],
  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      ...eslintPluginReactRefresh.configs.vite.rules,
      '@typescript-eslint/explicit-function-return-type': 'off',
      'padding-line-between-statements': [
        'warn',
        // export 语句前添加空行
        { blankLine: 'always', prev: '*', next: 'export' },
        // import 语句后添加空行
        { blankLine: 'always', prev: 'import', next: '*' },
        // 但 import 语句之间不需要空行
        { blankLine: 'any', prev: 'import', next: 'import' },
        // return 语句前添加空行
        { blankLine: 'always', prev: '*', next: 'return' }
      ]
    }
  },
  eslintConfigPrettier
)
