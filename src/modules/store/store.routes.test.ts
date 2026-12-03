import { describe, expect, it } from 'vitest'
import { createTestContext } from '../../test-utils/test-app.ts'

type TestContext = Awaited<ReturnType<typeof setup>>

interface StoreProduct {
  id: string
  name: string
  variants: Array<{ price: { amount: string } | null }>
}

interface StoreListBody {
  data: {
    items: StoreProduct[]
    pagination: { total: number }
  }
}

interface CategoryListBody {
  data: {
    items: Array<{ id: string; name: string; slug: string; isActive?: boolean }>
  }
}

function seedProduct(
  context: TestContext,
  name: string,
  fixedPrice: string,
  isPublished = true,
) {
  return context.products.create({
    name,
    categoryId: context.category.id,
    productType: 'FIXED_PRICE',
    isPublished,
    images: [],
    variants: [
      {
        name: 'Default',
        availableSizes: [],
        fixedPrice,
        isActive: true,
      },
    ],
  })
}

async function setup() {
  const context = createTestContext()
  const category = await context.categories.create({ name: 'Rings', slug: 'rings' })

  return { ...context, category }
}

describe('store routes', () => {
  it('lists only published products for the storefront', async () => {
    const context = await setup()
    await seedProduct(context, 'Gold Ring', '100')
    await seedProduct(context, 'Draft Ring', '100', false)

    const response = await context.app.request('/api/v1/store/products')
    const body = (await response.json()) as StoreListBody

    expect(response.status).toBe(200)
    expect(body.data.items.map((product) => product.name)).toEqual(['Gold Ring'])
  })

  it('searches and filters by category slug and material', async () => {
    const context = await setup()
    const gold = (await context.materials.findByCode('GOLD'))!
    const purity = gold.purities.find((candidate) => candidate.code === '18K')!
    await context.products.create({
      name: 'Gold Ring',
      categoryId: context.category.id,
      productType: 'FIXED_PRICE',
      isPublished: true,
      images: [],
      variants: [
        {
          name: 'Gold',
          materialId: gold.id,
          purityId: purity.id,
          availableSizes: [],
          fixedPrice: '100',
          isActive: true,
        },
      ],
    })
    await seedProduct(context, 'Silver Ring', '100')

    const searchResponse = await context.app.request(
      '/api/v1/store/products?search=gold&categorySlug=rings',
    )
    const searchBody = (await searchResponse.json()) as StoreListBody

    expect(searchBody.data.items.map((product) => product.name)).toEqual(['Gold Ring'])

    const materialResponse = await context.app.request(
      `/api/v1/store/products?materialCode=${gold.code}`,
    )
    const materialBody = (await materialResponse.json()) as StoreListBody

    expect(materialResponse.status).toBe(200)
    expect(materialBody.data.items.map((product) => product.name)).toEqual(['Gold Ring'])
  })

  it('sorts products by lowest variant price', async () => {
    const context = await setup()
    await seedProduct(context, 'Expensive Ring', '500')
    await seedProduct(context, 'Cheap Ring', '100')

    const response = await context.app.request(
      '/api/v1/store/products?sort=price_asc',
    )
    const body = (await response.json()) as StoreListBody

    expect(response.status).toBe(200)
    expect(body.data.items.map((product) => product.name)).toEqual([
      'Cheap Ring',
      'Expensive Ring',
    ])
  })

  it('returns safe category fields without internal flags', async () => {
    const context = await setup()

    const response = await context.app.request('/api/v1/store/categories')
    const body = (await response.json()) as CategoryListBody

    expect(response.status).toBe(200)
    expect(body.data.items).toEqual([
      { id: context.category.id, name: 'Rings', slug: 'rings', description: null },
    ])
    expect(body.data.items[0]?.isActive).toBeUndefined()
  })

  it('returns 404 for unpublished product details', async () => {
    const context = await setup()
    const draft = await seedProduct(context, 'Draft Ring', '100', false)

    const response = await context.app.request(`/api/v1/store/products/${draft.id}`)

    expect(response.status).toBe(404)
  })
})
