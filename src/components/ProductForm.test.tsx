// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProductForm } from './ProductForm'

afterEach(cleanup)

function upload() {
  const input = screen.getByLabelText('Scan label photo (OCR)')
  expect(input).toHaveAttribute('accept', 'image/*')
  expect(input).not.toHaveAttribute('capture')
  fireEvent.change(input, { target: { files: [new File(['photo'], 'label.png', { type: 'image/png' })] } })
}

it('shows OCR progress, applies a volume label to a new drink, and retains manual review edits on save', async () => {
  let finish!: (text: string) => void
  const recognize = vi.fn((_file: File, progress: (percent: number) => void) => {
    progress(64)
    return new Promise<string>(resolve => { finish = resolve })
  })
  const save = vi.fn().mockResolvedValue(undefined)
  render(<ProductForm barcode="03068320115153" product={null} save={save} recognize={recognize} />)
  upload()
  expect(screen.getByRole('status')).toHaveTextContent('Reading label… 64%')
  expect(screen.getByRole('button', { name: 'Save local product' })).toBeDisabled()
  finish('Serving size: 200 mL\nCalories 80\nTotal Sugars 8 g\nIngredients: Water, sugar.')
  await screen.findByText('Review the label readings before saving.')
  expect(screen.getByLabelText('Category')).toHaveValue('beverage')
  expect(screen.getByLabelText('Serving quantity (mL)')).toHaveValue(200)
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Test drink' } })
  fireEvent.change(screen.getByLabelText('Sugars (g)'), { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save local product' }))
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({
    name: 'Test drink', category: 'beverage', servingSize: '200 mL', servingQuantityG: 200,
    nutriments: { energyKj: 167.36, sugars: 5 }, ingredientsText: 'Water, sugar.',
    sources: expect.objectContaining({ servingSize: 'custom', servingQuantityG: 'custom' }),
  })))
})

it.each(['blank', 'error'])('keeps the partial record editable when OCR returns %s', async result => {
  const recognize = result === 'blank' ? vi.fn().mockResolvedValue('Unreadable') : vi.fn().mockRejectedValue(new Error('Cannot decode'))
  render(<ProductForm barcode="03068320115153" save={vi.fn()} recognize={recognize}
    product={{ barcode: '03068320115153', name: 'Partial label', nutriments: { protein: 4 }, sources: {} }} />)
  upload()
  await screen.findByText('Could not read nutrition values — enter manually or try a clearer photo.')
  expect(screen.getByLabelText('Protein (g)')).toHaveValue(4)
  expect(screen.getByRole('button', { name: 'Save local product' })).toBeEnabled()
})
