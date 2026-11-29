import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import App from './App.jsx'
// Gắn interceptor xử lý hết phiên / tài khoản bị khóa cho mọi request tới backend
import './api/axiosClient'
import { GoogleOAuthProvider } from '@react-oauth/google';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
  || '220247166301-8ski7u2m532jur99pbqbar3kt1n7gige.apps.googleusercontent.com';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* Client ID Google (không phải bí mật): đặt VITE_GOOGLE_CLIENT_ID trong .env khi đổi project Google */}
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  </React.StrictMode>,
)