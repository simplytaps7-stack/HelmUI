// @ts-nocheck
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './Root'
import { DeviceProvider } from './device'
import { Provider } from './store'
import '@fontsource-variable/plus-jakarta-sans'
import './styles.css'
import './education/education.css'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DeviceProvider>
      <Provider>
        <App />
      </Provider>
    </DeviceProvider>
  </React.StrictMode>,
)

