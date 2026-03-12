export type UserRole = 'admin' | 'operator'

export interface UserProfile {
  id: string
  name: string
  role: UserRole
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  expiredAt: number
  profile: UserProfile
}
