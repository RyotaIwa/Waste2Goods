import { z } from 'zod';

// Zod 4 deprecated the string-format methods (`z.string().email()`); the top-level
// `z.email()` format is used instead. It is attached with `.check()` so that the
// preceding `.trim()` still runs before the format is validated (behavior unchanged).
export const RegisterSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName:  z.string().trim().min(1, 'Last name is required').max(100),
  email:     z.string().trim().check(z.email('Invalid email format')).max(200),
  password:  z.string().min(6, 'Password must be at least 6 characters').max(120),
  phone:     z.string().trim().max(50).optional().or(z.literal('')),
  province:  z.string().trim().min(1, 'Province is required').max(100),
  city:      z.string().trim().min(1, 'City is required').max(100),
  barangayName: z.string().trim().min(1, 'Barangay is required').max(100),
  streetAddress: z.string().trim().max(255).optional().or(z.literal('')),
  barangayId: z.coerce.number().int().positive().optional().default(1),
});

export const LoginSchema = z.object({
  email:    z.string().trim().check(z.email('Invalid email')).max(200),
  password: z.string().min(1, 'Password is required').max(120),
  audience: z.enum(['resident', 'admin']).optional(),
});

export const TransactionSchema = z.object({
  userId:     z.string().trim().min(2, 'userId required').max(50),
  materialId: z.coerce.number().int().positive().default(1),
  weightKg:   z.coerce.number().positive('weightKg must be > 0').max(1000),
  kioskId:    z.string().trim().max(50).default('K-01'),
  // Real bottle count (there is no load cell on the machine). Optional here since this
  // endpoint is also used for manual/admin entry where only a weight might be known.
  quantity:   z.coerce.number().int().positive().max(1000).optional(),
});

export const RedeemSchema = z.object({
  userId:   z.string().trim().min(2, 'userId required').max(50),
  rewardId: z.coerce.number().int().positive('rewardId required'),
  quantity: z.coerce.number().int().positive().max(99).default(1),
});

export const RewardCRUDSchema = z.object({
  rewardName:    z.string().trim().min(1).max(200),
  pointsCost:    z.coerce.number().int().nonnegative(),
  stockQuantity: z.coerce.number().int().nonnegative().default(0),
  description:   z.string().trim().max(2000).optional().or(z.literal('')),
  category:      z.string().trim().max(100).optional().default('Eco Essentials'),
  icon:          z.string().trim().max(100).optional().default('🎁'),
  isSeasonal:    z.union([z.boolean(), z.literal(0), z.literal(1)]).optional().default(0),
  status:        z.string().trim().max(20).optional().default('active'),
});

export const RewardUpdateSchema = z.object({
  rewardName:    z.string().trim().min(1).max(200).optional(),
  pointsCost:    z.coerce.number().int().nonnegative().optional(),
  stockQuantity: z.coerce.number().int().nonnegative().optional(),
  description:   z.string().trim().max(2000).optional().or(z.literal('')),
  category:      z.string().trim().max(100).optional(),
  icon:          z.string().trim().max(100).optional(),
  isSeasonal:    z.union([z.boolean(), z.literal(0), z.literal(1)]).optional(),
  status:        z.string().trim().max(20).optional(),
});

export const AdminCreateSchema = z.object({
  firstName:   z.string().trim().min(1, 'First name is required').max(100),
  lastName:    z.string().trim().min(1, 'Last name is required').max(100),
  email:       z.string().trim().check(z.email('Invalid email format')).max(200),
  password:    z.string().min(6, 'Password must be at least 6 characters').max(120),
  barangayId:  z.coerce.number().int().positive().optional().default(1),
  roleId:      z.coerce.number().int().positive().optional().default(1),
});

export const UserCreateSchema = z.object({
  firstName:     z.string().trim().min(1, 'First name is required').max(100),
  lastName:      z.string().trim().min(1, 'Last name is required').max(100),
  email:         z.string().trim().check(z.email('Invalid email format')).max(200),
  password:      z.string().min(6, 'Password must be at least 6 characters').max(120),
  barangayId:    z.coerce.number().int().positive().optional().default(1),
  pointsBalance: z.coerce.number().int().nonnegative().optional().default(0),
  phone:         z.string().trim().max(50).optional().or(z.literal('')),
  province:      z.string().trim().max(100).optional().or(z.literal('')),
  city:          z.string().trim().max(100).optional().or(z.literal('')),
  barangayName:  z.string().trim().max(100).optional().default('Cabantian'),
  streetAddress: z.string().trim().max(255).optional().or(z.literal('')),
});

export const UserUpdateSchema = z.object({
  firstName:     z.string().trim().min(1).max(100).optional(),
  lastName:      z.string().trim().min(1).max(100).optional(),
  email:         z.string().trim().check(z.email('Invalid email')).max(200).optional(),
  barangayId:    z.coerce.number().int().positive().optional(),
  pointsBalance: z.coerce.number().int().nonnegative().optional(),
  phone:         z.string().trim().max(50).optional().or(z.literal('')),
  province:      z.string().trim().max(100).optional().or(z.literal('')),
  city:          z.string().trim().max(100).optional().or(z.literal('')),
  barangayName:  z.string().trim().max(100).optional(),
  streetAddress: z.string().trim().max(255).optional().or(z.literal('')),
  status:        z.string().trim().max(20).optional(),
  passwordHash:  z.string().max(255).optional(),
});

export const PointsAdjustSchema = z.object({
  delta:     z.coerce.number().int('delta must be an integer'),
  reason:    z.string().trim().max(500).optional().default('Admin adjustment'),
  adminId:   z.string().trim().max(50).optional().default('A-001'),
});

export const RedemptionStatusSchema = z.object({
  status: z.enum(['pending', 'approved', 'ready', 'claimed', 'completed', 'rejected']),
  adminId: z.string().trim().max(50).optional().default('A-001'),
});

export const TaskCRUDSchema = z.object({
  taskName:    z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  bonusPoints: z.coerce.number().int().nonnegative(),
  targetKg:    z.coerce.number().nonnegative().optional().default(0),
  target:      z.coerce.number().int().positive().optional().default(1),
  frequency:   z.enum(['daily', 'weekly', 'monthly']).optional().default('weekly'),
  materialId:  z.coerce.number().int().positive().optional(),
  status:      z.string().trim().max(20).optional().default('active'),
});

export const TaskUpdateSchema = z.object({
  taskName:    z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  bonusPoints: z.coerce.number().int().nonnegative().optional(),
  targetKg:    z.coerce.number().nonnegative().optional(),
  target:      z.coerce.number().int().positive().optional(),
  frequency:   z.enum(['daily', 'weekly', 'monthly']).optional(),
  materialId:  z.coerce.number().int().positive().optional(),
  status:      z.string().trim().max(20).optional(),
});

export const RedemptionClaimSchema = z.object({
  code: z.string().trim().min(1).max(16),
});

// Either specific notification ids, or all: true to mark everything currently shown as read.
export const NotificationReadSchema = z.object({
  ids: z.array(z.string().trim().min(1).max(120)).max(100).optional(),
  all: z.boolean().optional(),
});

export const KioskSessionSchema = z.object({
  userId:   z.string().trim().min(2).max(50),
  userName: z.string().trim().max(200).optional(),
  kioskId:  z.string().trim().max(50).optional().default('K-01'),
});

export const KioskPingSchema = z.object({
  userId: z.string().trim().min(2).max(50),
});

export function validateBody(schema) {
  return (req, res, next) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      const issues = (err?.issues || []).map(i => `${i.path.join('.')} ${i.message}`).join('; ');
      return res.status(400).json({ error: `Invalid input: ${issues || 'Validation failed'}` });
    }
  };
}
