import type { CustomerDto, CustomerRecord } from './customer.types.ts'

export function toCustomerDto(customer: CustomerRecord): CustomerDto {
  return {
    id: customer.id,
    userId: customer.userId,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    street: customer.street,
    number: customer.number,
    complement: customer.complement,
    neighborhood: customer.neighborhood,
    city: customer.city,
    state: customer.state,
    postalCode: customer.postalCode,
    country: customer.country,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  }
}
