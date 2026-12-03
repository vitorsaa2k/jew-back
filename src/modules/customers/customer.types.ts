export interface CustomerRecord {
  id: string
  userId: string | null
  name: string
  email: string
  phone: string | null
  street: string | null
  number: string | null
  complement: string | null
  neighborhood: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  country: string | null
  createdAt: Date
  updatedAt: Date
}

export interface CreateCustomerData {
  userId?: string | null
  name: string
  email: string
  phone?: string | null
  street?: string | null
  number?: string | null
  complement?: string | null
  neighborhood?: string | null
  city?: string | null
  state?: string | null
  postalCode?: string | null
  country?: string | null
}

export interface UpdateCustomerData {
  userId?: string | null
  name?: string
  email?: string
  phone?: string | null
  street?: string | null
  number?: string | null
  complement?: string | null
  neighborhood?: string | null
  city?: string | null
  state?: string | null
  postalCode?: string | null
  country?: string | null
}

export interface CustomerListParams {
  skip: number
  take: number
  search?: string
}

export interface CustomerListResult {
  items: CustomerRecord[]
  total: number
}

export interface CustomerDto {
  id: string
  userId: string | null
  name: string
  email: string
  phone: string | null
  street: string | null
  number: string | null
  complement: string | null
  neighborhood: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  country: string | null
  createdAt: Date
  updatedAt: Date
}

export interface CustomerPagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface CustomerListDto {
  items: CustomerDto[]
  pagination: CustomerPagination
}
