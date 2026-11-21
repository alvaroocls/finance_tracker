import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'
import { useSaveCategory } from '../../hooks/useCategories'
import type { Category } from '../../lib/types'

const schema = z.object({
  name: z.string().min(1, 'Enter a category name'),
  type: z.enum(['income', 'expense']),
  color: z.string(),
})

type FormValues = z.infer<typeof schema>

const EMPTY_VALUES: FormValues = {
  name: '',
  type: 'expense',
  color: '#3b82f6',
}

interface CategoryFormProps {
  open: boolean
  onClose: () => void
  category?: Category | null
  defaultType?: 'income' | 'expense'
}

export function CategoryForm({ open, onClose, category, defaultType }: CategoryFormProps) {
  const save = useSaveCategory()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES })

  useEffect(() => {
    if (!open) return
    if (category) {
      reset({ name: category.name, type: category.type, color: category.color })
    } else {
      reset({ ...EMPTY_VALUES, type: defaultType ?? 'expense' })
    }
  }, [open, category, defaultType, reset])

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      {
        id: category?.id,
        name: values.name.trim(),
        type: values.type,
        color: values.color,
      },
      {
        onSuccess: () => {
          toast.success(category ? 'Category updated' : 'Category created')
          onClose()
        },
        onError: (error) => toast.error(error.message),
      },
    )
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={category ? 'Edit category' : 'Add category'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="category-name">Name</Label>
          <Input id="category-name" placeholder="e.g. Coffee" {...register('name')} />
          {errors.name && <p className="text-xs text-rose-500">{errors.name.message}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="category-type">Type</Label>
            <Select id="category-type" {...register('type')}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="category-color">Color</Label>
            <input
              id="category-color"
              type="color"
              className="h-10 w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/5"
              {...register('color')}
            />
          </div>
        </div>
      </form>
    </Modal>
  )
}
