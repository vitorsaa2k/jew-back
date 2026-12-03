import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { parseParams, parseQuery } from '../../shared/validation/validate.ts'
import { productIdParamSchema } from '../catalog/product.schemas.ts'
import type { ProductService } from '../catalog/product.service.ts'
import type { CategoryService } from '../categories/category.service.ts'
import { storeProductListQuerySchema } from './store.schemas.ts'

export interface StoreRouteDeps {
  productService: ProductService
  categoryService: CategoryService
}

export function createStoreRoutes({ productService, categoryService }: StoreRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.get('/products', async (c) => {
    const query = parseQuery(c, storeProductListQuerySchema)
    const result = await productService.list(
      {
        ...query,
        includeUnpublished: false,
        includeArchived: false,
      },
      false,
    )

    return c.json(successResponse(result, 'Products retrieved successfully'))
  })

  routes.get('/products/:id', async (c) => {
    const { id } = parseParams(c, productIdParamSchema)
    const product = await productService.getById(id, false, false)

    return c.json(successResponse({ product }, 'Product retrieved successfully'))
  })

  routes.get('/categories', async (c) => {
    const categories = await categoryService.list(false)

    return c.json(
      successResponse(
        {
          items: categories.map((category) => ({
            id: category.id,
            name: category.name,
            slug: category.slug,
            description: category.description,
          })),
        },
        'Categories retrieved successfully',
      ),
    )
  })

  return routes
}
