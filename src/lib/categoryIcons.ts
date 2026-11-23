import {
  Banknote,
  Briefcase,
  Car,
  Coffee,
  Coins,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Plane,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Tag,
  TrendingUp,
  Utensils,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { CategoryType } from './types'

const ICON_RULES: Array<{ pattern: RegExp; icon: LucideIcon }> = [
  { pattern: /salary|gaji|payroll|paycheck|upah/i, icon: Banknote },
  { pattern: /freelance|project|bonus|work/i, icon: Briefcase },
  { pattern: /invest|saham|dividen|reksa|crypto/i, icon: TrendingUp },
  { pattern: /coffee|kopi|cafe|drink|minum|boba/i, icon: Coffee },
  { pattern: /food|dining|makan|lunch|dinner|breakfast|snack|resto/i, icon: Utensils },
  { pattern: /grocer|mart|supermarket|pasar/i, icon: ShoppingCart },
  { pattern: /laundry|cuci/i, icon: Shirt },
  { pattern: /transport|bensin|fuel|gojek|grab|ojol|parkir|tol|bus|train/i, icon: Car },
  { pattern: /bill|utilit|listrik|internet|wifi|pulsa|tagihan|water|air|subscri/i, icon: Zap },
  { pattern: /shop|belanja|tokopedia|shopee|cloth|baju|gadget/i, icon: ShoppingBag },
  { pattern: /entertain|game|movie|nonton|film|music|spotify|netflix|hiburan|hobby/i, icon: Gamepad2 },
  { pattern: /health|kesehatan|med|obat|dokter|gym|sport/i, icon: HeartPulse },
  { pattern: /educat|pendidikan|book|buku|course|kursus|school|kuliah/i, icon: GraduationCap },
  { pattern: /hous|kost|kos|rent|sewa|rumah|home/i, icon: Home },
  { pattern: /travel|trip|hotel|flight|tiket|liburan/i, icon: Plane },
  { pattern: /gift|hadiah|donat|donasi|charity|sedekah/i, icon: Gift },
]

export function getCategoryIcon(name: string, type?: CategoryType): LucideIcon {
  for (const rule of ICON_RULES) {
    if (rule.pattern.test(name)) return rule.icon
  }
  return type === 'income' ? Coins : Tag
}
