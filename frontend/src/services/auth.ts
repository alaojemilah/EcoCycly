
import { API_URL } from './api'

export interface RegisterData {
  full_name: string
  email: string
  password: string
  phone?: string
}

export interface LoginData {
  email: string
  password: string
}

export interface User {
  user_id: string
  full_name: string
  email: string
  phone?: string
  role: 'user' | 'admin'
  is_active: boolean
}

export interface AuthResponse {
  access_token: string
  refresh_token: string
  token_type: string
  user: User
}

export interface WasteReportData {
  problem_type: string
  area: string
  description: string
  latitude?: number | null
  longitude?: number | null
}

export async function registerUser(data: RegisterData) {
  const response = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.detail || 'Registration failed.')
  }

  return result
}

export async function loginUser(data: LoginData): Promise<AuthResponse> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.detail || 'Login failed.')
  }

  return result
}

export async function submitWasteReport(
  data: WasteReportData,
  accessToken: string
) {
  const response = await fetch(`${API_URL}/reports/submit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.detail || 'Could not submit waste report.')
  }

  return result
}

export async function uploadReportImage(
  reportId: number,
  image: File,
  accessToken: string
) {
  const formData = new FormData()

  formData.append('image', image)

  const response = await fetch(
    `${API_URL}/reports/${reportId}/image`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: formData,
    }
  )

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.detail || 'Could not upload image.')
  }

  return result
}
