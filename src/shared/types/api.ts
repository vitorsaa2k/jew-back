export interface ApiSuccess<T> {
  success: true
  data: T
  message: string
}

export interface ErrorDetail {
  path: string
  message: string
  code: string
}

export interface ApiErrorBody {
  success: false
  error: {
    code: string
    message: string
    details?: ErrorDetail[]
  }
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody
