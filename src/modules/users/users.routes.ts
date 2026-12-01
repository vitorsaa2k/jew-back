import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createRequireAuth, createRequirePermission } from '../../shared/middleware/auth.ts'
import { PERMISSIONS } from '../../shared/auth/permissions.ts'
import { parseJson, parseParams, parseQuery } from '../../shared/validation/validate.ts'
import type { UsersService } from './users.service.ts'
import type { SessionService } from '../auth/session.service.ts'
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from './users.schemas.ts'

export interface EmployeeRouteDeps {
  usersService: UsersService
  sessionService: SessionService
}

export function createEmployeeRoutes({ usersService, sessionService }: EmployeeRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.use('*', createRequireAuth(sessionService))
  routes.use('*', createRequirePermission(PERMISSIONS.EMPLOYEES_MANAGE))

  routes.post('/', async (c) => {
    const input = await parseJson(c, createEmployeeSchema)
    const employee = await usersService.createEmployee(c.get('user'), input)

    return c.json(successResponse({ user: employee }, 'Employee created successfully'), 201)
  })

  routes.get('/', async (c) => {
    const query = parseQuery(c, listEmployeesQuerySchema)
    const result = await usersService.listEmployees(c.get('user'), query)

    return c.json(successResponse(result, 'Employees retrieved successfully'))
  })

  routes.patch('/:id', async (c) => {
    const { id } = parseParams(c, employeeIdParamSchema)
    const input = await parseJson(c, updateEmployeeSchema)
    const employee = await usersService.updateEmployee(c.get('user'), id, input)

    return c.json(successResponse({ user: employee }, 'Employee updated successfully'))
  })

  return routes
}
