import { z } from 'zod'
import { prisma, disconnectDatabase } from '../shared/database/prisma.ts'
import { createUserRepository } from '../modules/users/user.repository.prisma.ts'
import { createOwnerService } from '../modules/users/owner.service.ts'

const ownerEnvSchema = z.object({
  OWNER_NAME: z.string().trim().min(2).max(100),
  OWNER_EMAIL: z.email(),
  OWNER_PASSWORD: z.string().min(12).max(128),
})

const parsed = ownerEnvSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid owner bootstrap environment:')
  for (const issue of parsed.error.issues) {
    console.error(`- ${issue.path.join('.')}: ${issue.message}`)
  }
  process.exit(1)
}

const users = createUserRepository(prisma)
const ownerService = createOwnerService({ users })

try {
  const owner = await ownerService.createOwner({
    name: parsed.data.OWNER_NAME,
    email: parsed.data.OWNER_EMAIL,
    password: parsed.data.OWNER_PASSWORD,
  })

  console.log(`Owner account created: ${owner.email} (${owner.id})`)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
} finally {
  await disconnectDatabase()
}
