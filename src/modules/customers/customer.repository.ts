import type {
  CreateCustomerData,
  CustomerListParams,
  CustomerListResult,
  CustomerRecord,
  UpdateCustomerData,
} from './customer.types.ts'

export interface CustomerRepository {
  findById(id: string): Promise<CustomerRecord | null>
  findByUserId(userId: string): Promise<CustomerRecord | null>
  findByEmail(email: string): Promise<CustomerRecord | null>
  findMany(params: CustomerListParams): Promise<CustomerListResult>
  create(data: CreateCustomerData): Promise<CustomerRecord>
  update(id: string, data: UpdateCustomerData): Promise<CustomerRecord>
  linkUser(id: string, userId: string): Promise<CustomerRecord>
}
