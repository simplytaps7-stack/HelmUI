// @ts-nocheck
import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css' // before the page styles, so those win
import App from './Root'
import { DeviceProvider } from './device'
import { Provider } from './store'
import { AppErrorBanner, AppErrorBoundary } from './AppErrors'
import '@fontsource-variable/plus-jakarta-sans'
import { installImageFallback } from './imageFallback'

installImageFallback()

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <AppErrorBanner />
      <DeviceProvider>
        <Provider>
          <App />
        </Provider>
      </DeviceProvider>
    </AppErrorBoundary>
  </React.StrictMode>,
)

