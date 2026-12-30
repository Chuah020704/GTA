import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir:'tests', testMatch:'**/*.spec.mjs', workers:1, timeout:150000,
  expect:{timeout:20000},
  use:{
    baseURL:process.env.GAME_URL || 'http://127.0.0.1:4173/',
    viewport:{width:1440,height:900},
    launchOptions:{args:['--enable-unsafe-swiftshader']},
    screenshot:'only-on-failure',
  },
  webServer:process.env.GAME_URL?undefined:{
    command:'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url:'http://127.0.0.1:4173/',reuseExistingServer:false,
  },
})