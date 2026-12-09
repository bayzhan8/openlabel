// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

afterEach(cleanup)

it('replaces a broken app with a reload action', () => {
  function Broken(): never { throw new Error('Test render failure') }
  render(<ErrorBoundary><Broken /></ErrorBoundary>, { onCaughtError: () => undefined })
  expect(screen.getByRole('heading', { name: 'OpenLabel could not continue' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Reload OpenLabel' })).toBeVisible()
})
