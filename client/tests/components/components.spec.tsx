import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Provider } from 'react-redux'
import { makeStore } from '@/app/store'
import { MonthPicker } from '@/components/ui/MonthPicker'
import { ProgressBar } from '@/components/ui/Progress'
import { TransactionDialog } from '@/features/transactions/TransactionDialog'

describe('ProgressBar', () => {
  it('exposes the ratio and caps the bar at 100 %', () => {
    const { container } = render(<ProgressBar value={600} max={400} label="Food budget used" />)
    const bar = screen.getByRole('progressbar', { name: 'Food budget used' })
    expect(bar).toHaveAttribute('aria-valuetext', '150%')
    expect(bar).toHaveAttribute('aria-valuenow', '400')
    const fill = container.querySelector('[style]') as HTMLElement
    expect(fill.style.width).toBe('100%')
    expect(fill.className).toContain('bg-danger')
  })
})

describe('MonthPicker', () => {
  function Harness() {
    const [month, setMonth] = useState('2026-01')
    return (
      <>
        <MonthPicker value={month} onChange={setMonth} />
        <output>{month}</output>
      </>
    )
  }

  it('steps across year boundaries', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: /Previous month/ }))
    expect(screen.getByRole('status')).toHaveTextContent('2025-12')
    await userEvent.click(screen.getByRole('button', { name: /Next month/ }))
    await userEvent.click(screen.getByRole('button', { name: /Next month/ }))
    expect(screen.getByRole('status')).toHaveTextContent('2026-02')
  })
})

describe('TransactionDialog', () => {
  const calls: Array<{ method: string; url: string; body: unknown }> = []
  let postStatus = 201

  beforeEach(() => {
    calls.length = 0
    postStatus = 201
    // fetchBaseQuery builds `new Request('/api/v1/...')`. Node's Request needs an
    // absolute URL and rejects jsdom's AbortSignal, so adapt both.
    class RelativeRequest extends Request {
      constructor(input: RequestInfo | URL, init: RequestInit = {}) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { signal, ...rest } = init
        const url =
          typeof input === 'string' && input.startsWith('/') ? `http://localhost${input}` : input
        super(url, rest)
      }
    }
    vi.stubGlobal('Request', RelativeRequest)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (req: Request) => {
        const url = new URL(req.url).pathname
        const body = req.method === 'GET' ? undefined : await req.json()
        calls.push({ method: req.method, url, body })
        const json = (status: number, data: unknown) =>
          new Response(JSON.stringify(data), {
            status,
            headers: { 'Content-Type': 'application/json' },
          })
        if (url === '/api/v1/categories') {
          return json(200, [
            { id: 'c1', name: 'Groceries', transactionCount: 0, createdAt: '', updatedAt: '' },
          ])
        }
        if (url === '/api/v1/transactions' && req.method === 'POST') {
          return postStatus === 201
            ? json(201, { id: 't1', ...(body as object), category: null })
            : json(postStatus, { statusCode: postStatus, error: 'x', message: 'Server exploded' })
        }
        return json(404, { statusCode: 404, error: 'Not Found', message: 'nope' })
      }),
    )
  })

  afterEach(() => vi.unstubAllGlobals())

  function renderDialog(onClose = vi.fn()) {
    render(
      <Provider store={makeStore()}>
        <TransactionDialog open onClose={onClose} />
      </Provider>,
    )
    return onClose
  }

  const posts = () => calls.filter((c) => c.method === 'POST')

  it('validates before sending anything', async () => {
    renderDialog()
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(screen.getByText('Enter a title')).toBeInTheDocument()
    expect(screen.getByText('Enter an amount')).toBeInTheDocument()
    expect(posts()).toHaveLength(0)
  })

  it('sends cents, the chosen category and a client id, then closes', async () => {
    const onClose = renderDialog()
    await userEvent.click(screen.getByLabelText('Income'))
    await userEvent.type(screen.getByLabelText('Title'), 'Salary')
    await userEvent.type(screen.getByLabelText('Amount'), '2,500.10')
    await screen.findByRole('option', { name: 'Groceries' })
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'c1')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(posts()[0].body).toMatchObject({
      type: 'income',
      title: 'Salary',
      amountCents: 250010,
      categoryId: 'c1',
      note: null,
      clientId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    })
  })

  it('reuses the same client id when a failed submit is retried', async () => {
    postStatus = 500
    const onClose = renderDialog()
    await userEvent.type(screen.getByLabelText('Title'), 'Coffee')
    await userEvent.type(screen.getByLabelText('Amount'), '3.5')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(await screen.findByText('Server exploded')).toBeInTheDocument()

    postStatus = 201
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())

    const [first, second] = posts().map((c) => (c.body as { clientId: string }).clientId)
    expect(second).toBe(first)
  })
})
