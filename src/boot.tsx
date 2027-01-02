// The workbench: engine, App, service worker. Loaded by main.tsx for every address except the phone voting page (`#vote…`).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './family/switcher.js'
import './index.css'
import { followLaunchLinks, registerServiceWorker } from './pwa/register'
import { greetQuaeraOpener } from './core/quaeraLink'
import { App } from './ui/App'
import { followAddress, initEngine } from './ui/store'
import { startWhenRead } from './ui/engineGate'

followAddress()
// the engine and the offline copy: at once, except on a page that is only read, where they wait for its text (ui/engineGate.ts)
startWhenRead(() => {
  void initEngine()
  registerServiceWorker()
})
// is the window that opened Lab the trainer? then "Count it in Quaera" returns to it (core/quaeraLink.ts)
greetQuaeraOpener()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

followLaunchLinks()
