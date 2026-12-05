
import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react'

import type { AuthResponse, User } from '../services/auth'
import { loginUser } from '../services/auth'

interface AuthContextType {
  user: User | null
  accessToken: string | null
  login: (email: string, password: string) => Promise<AuthResponse>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const STORAGE_KEY = 'ecocycly_auth'

function getSavedAuth(): AuthResponse | null {
  try {
    const savedAuth = localStorage.getItem(STORAGE_KEY)

    if (!savedAuth) {
      return null
    }

    return JSON.parse(savedAuth) as AuthResponse
  } catch {
    localStorage.removeItem(STORAGE_KEY)
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthResponse | null>(getSavedAuth)

  async function login(
    email: string,
    password: string
  ): Promise<AuthResponse> {
    const result = await loginUser({ email, password })

    setAuth(result)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(result))

    return result
  }

  function logout() {
    setAuth(null)
    localStorage.removeItem(STORAGE_KEY)
  }

  return (
    <AuthContext.Provider
      value={{
        user: auth?.user ?? null,
        accessToken: auth?.access_token ?? null,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }

  return context
}
