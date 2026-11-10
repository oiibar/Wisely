import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { RouterProvider } from 'react-router'
import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import { createRouter } from '@/app/router'
import { createBrowserStore } from '@/app/store'
import '@/styles/index.css'

const store = createBrowserStore()
const router = createRouter()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastContainer position="bottom-right" autoClose={3000} theme="dark" newestOnTop limit={3} />
    </Provider>
  </StrictMode>,
)
