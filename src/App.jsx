import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { ProtectedRoute, PublicOnlyRoute } from './components/Routes'
import SignOutOverlay from './components/SignOutOverlay'
import Login from './pages/Login'
import Register from './pages/Register'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Profile from './pages/Profile'
import ChatLayout, { EmptyChat } from './pages/ChatLayout'
import ChatWindow from './components/chat/ChatWindow'
import { Analytics } from '@vercel/analytics/react'

function AppRoutes() {
  const { signingOut } = useAuth()
  return (
    <>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
        </Route>
        {/* Accessible avec la session de récupération créée par le lien email */}
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<ChatLayout />}>
            <Route path="/" element={<EmptyChat />} />
            <Route path="/c/:conversationId" element={<ChatWindow />} />
          </Route>
          <Route path="/profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <SignOutOverlay open={signingOut} />
      <Analytics />
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
