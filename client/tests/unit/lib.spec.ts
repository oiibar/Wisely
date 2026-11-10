import { cleanParams, exportUrl } from '@/api/endpoints'
import { validateEmail, validatePassword, validateUsername } from '@/features/auth/validation'
import { validateCategoryName } from '@/features/categories/validation'
import { emptyForm, toInput, validateTransaction } from '@/features/transactions/transactionForm'
import { addMonths, currentMonth, isMonth, monthRange, today } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import { safeRedirect, uuid } from '@/lib/ids'
import { centsToInput, formatMoney, parseAmount, signedCents } from '@/lib/money'

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.05', 1205],
    ['0.01', 1],
    ['1,234.56', 123456],
    ['12,50', 1250],
    [' 7 ', 700],
    ['1 000', 100000],
  ])('%j -> %i cents', (input, cents) => {
    expect(parseAmount(input)).toBe(cents)
  })

  it.each(['', 'abc', '-5', '0', '0.00', '1.234', '1e3', '12.', '.5'])('rejects %j', (input) => {
    expect(parseAmount(input)).toBeNull()
  })

  it('never goes through floating point', () => {
    // 0.1 + 0.2 style errors would make this 1028 or 1030.
    expect(parseAmount('10.29')).toBe(1029)
    expect(parseAmount('4.35')).toBe(435)
  })
})

describe('money formatting', () => {
  it('formats cents with the currency', () => {
    expect(formatMoney(123456, 'USD')).toMatch(/1,234\.56/)
    expect(formatMoney(-500, 'USD')).toMatch(/-.*5\.00/)
    expect(formatMoney(500, 'USD', { signed: true })).toMatch(/^\+/)
    expect(formatMoney(0, 'USD', { signed: true })).not.toMatch(/[+-]/)
  })

  it('does not crash on an unknown currency code', () => {
    expect(formatMoney(100, 'XXX!')).toMatch(/1\.00/)
  })

  it('round-trips the edit format and applies the sign by type', () => {
    expect(centsToInput(123405)).toBe('1234.05')
    expect(parseAmount(centsToInput(99))).toBe(99)
    expect(signedCents('expense', 250)).toBe(-250)
    expect(signedCents('income', 250)).toBe(250)
  })
})

describe('dates', () => {
  it('uses the local calendar', () => {
    const d = new Date(2026, 0, 5, 23, 30)
    expect(today(d)).toBe('2026-01-05')
    expect(currentMonth(d)).toBe('2026-01')
  })

  it('shifts months across years', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2025-12', 1)).toBe('2026-01')
    expect(addMonths('2026-06', -18)).toBe('2024-12')
  })

  it('computes inclusive month ranges incl. leap years', () => {
    expect(monthRange('2024-02')).toEqual({ from: '2024-02-01', to: '2024-02-29' })
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })

  it('validates months', () => {
    expect(isMonth('2026-11')).toBe(true)
    expect(isMonth('2026-13')).toBe(false)
    expect(isMonth('2026-1')).toBe(false)
    expect(isMonth(null)).toBe(false)
  })
})

describe('transaction form', () => {
  const valid = { ...emptyForm('2026-11-08'), title: ' Groceries ', amount: '45.99' }

  it('accepts a valid form and builds the API payload', () => {
    expect(validateTransaction(valid)).toEqual({})
    expect(toInput({ ...valid, note: '  ' })).toEqual({
      type: 'expense',
      title: 'Groceries',
      amountCents: 4599,
      occurredOn: '2026-11-08',
      categoryId: null,
      note: null,
    })
  })

  it('reports each invalid field', () => {
    const errors = validateTransaction({
      ...valid,
      title: '',
      amount: '-3',
      occurredOn: '1969-12-31',
      note: 'x'.repeat(501),
    })
    expect(Object.keys(errors).sort()).toEqual(['amount', 'note', 'occurredOn', 'title'])
    expect(validateTransaction({ ...valid, amount: '10000001' }).amount).toMatch(/too large/)
  })
})

describe('category name', () => {
  it('mirrors the API rule', () => {
    expect(validateCategoryName('Rent')).toBeUndefined()
    expect(validateCategoryName('   ')).toBeDefined()
    expect(validateCategoryName('x'.repeat(41))).toBeDefined()
  })
})

describe('query params', () => {
  it('drops empty filters and builds the export link', () => {
    expect(cleanParams({ q: '', type: 'expense', from: undefined, page: 1 })).toEqual({
      type: 'expense',
      page: 1,
    })
    expect(exportUrl({})).toBe('/api/v1/transactions/export')
    expect(exportUrl({ categoryId: 'none', q: 'a&b' })).toBe(
      '/api/v1/transactions/export?categoryId=none&q=a%26b',
    )
  })
})

describe('errorMessage', () => {
  it('uses the API message, the first validation message, or a status-specific fallback', () => {
    expect(errorMessage({ status: 401, data: { message: 'Email or password is incorrect' } })).toBe(
      'Email or password is incorrect',
    )
    expect(
      errorMessage({ status: 400, data: { message: ['amountCents must not be less than 1'] } }),
    ).toBe('AmountCents must not be less than 1')
    expect(errorMessage({ status: 'FETCH_ERROR', error: 'x' })).toMatch(/reach the server/)
    expect(errorMessage({ status: 429, data: {} })).toMatch(/Too many attempts/)
    expect(errorMessage({ status: 503, data: {} })).toMatch(/server had a problem/)
    expect(errorMessage(new Error('boom'))).toMatch(/Something went wrong/)
  })
})

describe('safeRedirect', () => {
  it.each([
    ['/transactions', '/transactions'],
    ['/budgets?month=2026-11', '/budgets?month=2026-11'],
    ['//evil.example', '/dashboard'],
    ['https://evil.example', '/dashboard'],
    ['/\\evil.example', '/dashboard'],
    [null, '/dashboard'],
  ])('%s -> %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected)
  })
})

describe('uuid', () => {
  it('generates v4 ids', () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

describe('auth validation', () => {
  it('mirrors the API rules', () => {
    expect(validateEmail('a@b.co')).toBeUndefined()
    expect(validateEmail('nope')).toBeDefined()
    expect(validateUsername('saver_01')).toBeUndefined()
    expect(validateUsername('ab')).toBeDefined()
    expect(validateUsername('has space')).toBeDefined()
    expect(validatePassword('short1')).toBeDefined()
    expect(validatePassword('longenough')).toMatch(/number/)
    expect(validatePassword('12345678')).toMatch(/letter/)
    expect(validatePassword('longenough1')).toBeUndefined()
  })
})
