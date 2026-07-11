import {
  ORDER_STATUSES,
  type Order,
  type OrderEventName,
  type OrderStatus,
  type OrderStreamEvent,
} from '@shared/types'

export interface DashboardConfig {
  coreUrl: string
  storeId: string
  mode: 'mock' | 'real'
}

export type StreamPhase = 'connecting' | 'open' | 'reconnecting' | 'offline' | 'closed'

export interface StreamState {
  phase: StreamPhase
  attempt: number
  retryInMs?: number
}

export interface StreamCallbacks {
  onEvent: (event: OrderStreamEvent) => void
  onSnapshot?: (orders: Order[]) => void
  onState?: (state: StreamState) => void
  onError?: (error: Error) => void
}

export interface StreamHandle {
  reconnect: () => void
  dispose: () => void
}

export interface OrdersApi {
  list: (signal?: AbortSignal) => Promise<Order[]>
  patchStatus: (orderId: string, status: OrderStatus, signal?: AbortSignal) => Promise<Order | null>
  subscribe: (callbacks: StreamCallbacks) => StreamHandle
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['accepted', 'rejected'],
  accepted: ['preparing'],
  preparing: ['ready'],
  ready: ['completed'],
  completed: [],
  rejected: [],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value)
}

function isOrder(value: unknown): value is Order {
  if (!isRecord(value) || !isRecord(value.seat) || !Array.isArray(value.items)) return false

  const seat = value.seat
  const itemsAreValid = value.items.every((item) => {
    if (!isRecord(item)) return false
    return (
      typeof item.name === 'string' &&
      typeof item.quantity === 'number' &&
      Number.isFinite(item.quantity) &&
      item.quantity > 0 &&
      isNullableString(item.options) &&
      typeof item.raw === 'string'
    )
  })

  return (
    typeof value.order_id === 'string' &&
    typeof value.customer_phone === 'string' &&
    typeof seat.raw === 'string' &&
    isNullableString(seat.section) &&
    isNullableString(seat.row) &&
    isNullableString(seat.seat_no) &&
    itemsAreValid &&
    typeof value.store_id === 'string' &&
    isOrderStatus(value.status) &&
    typeof value.parse_confidence === 'number' &&
    Number.isFinite(value.parse_confidence) &&
    value.parse_confidence >= 0 &&
    value.parse_confidence <= 1 &&
    typeof value.needs_clarification === 'boolean' &&
    isNullableString(value.clarification_reason) &&
    typeof value.raw_message === 'string' &&
    typeof value.created_at === 'string' &&
    Number.isFinite(Date.parse(value.created_at)) &&
    typeof value.updated_at === 'string' &&
    Number.isFinite(Date.parse(value.updated_at))
  )
}

function parseJsonText(value: unknown): unknown {
  if (typeof value !== 'string') return value
  return JSON.parse(value) as unknown
}

function decodeOrder(value: unknown): Order {
  const parsed = parseJsonText(value)
  if (!isOrder(parsed)) throw new Error('주문 데이터가 공유 계약과 일치하지 않습니다.')
  return parsed
}

function decodeOrderList(payload: unknown): Order[] {
  const parsed = parseJsonText(payload)
  let candidate: unknown = parsed

  if (isRecord(parsed)) {
    candidate = parsed.orders ?? parsed.data
  }

  if (!Array.isArray(candidate)) throw new Error('주문 목록 응답 형식을 확인할 수 없습니다.')
  return candidate.map(decodeOrder)
}

function decodePatchResponse(payload: unknown): Order {
  const parsed = parseJsonText(payload)
  const candidate = isRecord(parsed) ? (parsed.order ?? parsed.data ?? parsed) : parsed
  return decodeOrder(candidate)
}

function decodeStreamEvent(rawData: string, namedEvent?: OrderEventName): OrderStreamEvent {
  const parsed = parseJsonText(rawData)

  if (isRecord(parsed) && (parsed.event === 'order.created' || parsed.event === 'order.updated')) {
    const envelopeEvent = parsed.event
    if (namedEvent && namedEvent !== envelopeEvent) {
      throw new Error('SSE 이벤트 이름과 payload 이벤트 이름이 다릅니다.')
    }
    return { event: envelopeEvent, data: decodeOrder(parsed.data) }
  }

  if (!namedEvent) throw new Error('SSE message에 event 이름이 없습니다.')
  return { event: namedEvent, data: decodeOrder(parsed) }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim()
  return trimmed === '/' ? '' : trimmed.replace(/\/+$/, '')
}

async function readResponseBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

function errorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === 'string' && payload.trim()) return payload
  if (isRecord(payload) && typeof payload.message === 'string') return payload.message
  if (isRecord(payload) && typeof payload.error === 'string') return payload.error
  return fallback
}

function createRealApi(config: DashboardConfig): OrdersApi {
  const configuredCoreUrl = config.coreUrl.trim()
  const baseUrl = normalizeBaseUrl(configuredCoreUrl)
  const storeId = config.storeId.trim()

  if (!configuredCoreUrl) throw new Error('실서버 모드에는 VITE_CORE_URL이 필요합니다.')
  if (!storeId) throw new Error('VITE_STORE_ID가 비어 있습니다.')

  const list = async (signal?: AbortSignal): Promise<Order[]> => {
    const query = new URLSearchParams({ store_id: storeId })
    const response = await fetch(`${baseUrl}/api/orders?${query}`, {
      signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    const payload = await readResponseBody(response)

    if (!response.ok) {
      throw new ApiError(errorMessage(payload, '주문 목록을 불러오지 못했습니다.'), response.status)
    }

    return decodeOrderList(payload).filter((order) => order.store_id === storeId)
  }

  const patchStatus = async (
    orderId: string,
    status: OrderStatus,
    signal?: AbortSignal,
  ): Promise<Order | null> => {
    const response = await fetch(`${baseUrl}/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status }),
    })
    const payload = await readResponseBody(response)

    if (!response.ok) {
      throw new ApiError(errorMessage(payload, '주문 상태를 바꾸지 못했습니다.'), response.status)
    }
    if (response.status === 204 || payload === null) return null

    const order = decodePatchResponse(payload)
    if (order.order_id !== orderId || order.store_id !== storeId) {
      throw new Error('상태 변경 응답의 주문 정보가 요청과 일치하지 않습니다.')
    }
    return order
  }

  const subscribe = (callbacks: StreamCallbacks): StreamHandle => {
    let disposed = false
    let source: EventSource | null = null
    let retryTimer: number | null = null
    let attempt = 0
    let hasOpened = false
    let generation = 0

    const emitState = (state: StreamState) => callbacks.onState?.(state)

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer)
        retryTimer = null
      }
    }

    const closeSource = () => {
      generation += 1
      source?.close()
      source = null
    }

    const scheduleReconnect = () => {
      if (disposed || !navigator.onLine || retryTimer !== null) return
      attempt += 1
      const baseDelay = Math.min(30_000, 1_000 * 2 ** Math.min(attempt - 1, 5))
      const retryInMs = Math.round(baseDelay * (0.85 + Math.random() * 0.3))
      emitState({ phase: 'reconnecting', attempt, retryInMs })
      retryTimer = window.setTimeout(() => {
        retryTimer = null
        connect()
      }, retryInMs)
    }

    const dispatch = (message: MessageEvent<string>, namedEvent?: OrderEventName) => {
      try {
        const event = decodeStreamEvent(message.data, namedEvent)
        if (event.data.store_id === storeId) callbacks.onEvent(event)
      } catch (error) {
        callbacks.onError?.(error instanceof Error ? error : new Error('SSE 이벤트를 읽지 못했습니다.'))
      }
    }

    const connect = () => {
      if (disposed) return
      clearRetry()
      closeSource()

      if (!navigator.onLine) {
        emitState({ phase: 'offline', attempt })
        return
      }

      emitState({ phase: hasOpened ? 'reconnecting' : 'connecting', attempt })
      const query = new URLSearchParams({ store_id: storeId })
      const streamUrl = `${baseUrl}/api/stream?${query}`
      const currentGeneration = generation

      try {
        const currentSource = new EventSource(streamUrl)
        source = currentSource

        currentSource.onopen = () => {
          if (disposed || source !== currentSource || generation !== currentGeneration) return
          hasOpened = true
          attempt = 0
          emitState({ phase: 'open', attempt: 0 })

          void list()
            .then((orders) => {
              if (!disposed && source === currentSource) callbacks.onSnapshot?.(orders)
            })
            .catch((error: unknown) => {
              if (!disposed && source === currentSource && generation === currentGeneration) {
                callbacks.onError?.(
                  error instanceof Error ? error : new Error('재연결 후 주문 목록을 동기화하지 못했습니다.'),
                )
              }
            })
        }

        currentSource.addEventListener('order.created', (event) => {
          if (!disposed && source === currentSource) {
            dispatch(event as MessageEvent<string>, 'order.created')
          }
        })
        currentSource.addEventListener('order.updated', (event) => {
          if (!disposed && source === currentSource) {
            dispatch(event as MessageEvent<string>, 'order.updated')
          }
        })
        currentSource.onmessage = (event) => {
          if (!disposed && source === currentSource) dispatch(event)
        }
        currentSource.onerror = () => {
          if (disposed || source !== currentSource) return
          closeSource()
          scheduleReconnect()
        }
      } catch (error) {
        callbacks.onError?.(error instanceof Error ? error : new Error('실시간 연결을 열지 못했습니다.'))
        scheduleReconnect()
      }
    }

    const handleOffline = () => {
      if (disposed) return
      clearRetry()
      closeSource()
      emitState({ phase: 'offline', attempt })
    }

    const handleOnline = () => {
      if (disposed) return
      attempt = 0
      connect()
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    connect()

    return {
      reconnect: () => {
        if (disposed) return
        attempt = 0
        connect()
      },
      dispose: () => {
        if (disposed) return
        disposed = true
        clearRetry()
        closeSource()
        window.removeEventListener('offline', handleOffline)
        window.removeEventListener('online', handleOnline)
        emitState({ phase: 'closed', attempt: 0 })
      },
    }
  }

  return { list, patchStatus, subscribe }
}

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

function seedMockOrders(): Order[] {
  return [
    {
      order_id: 'mock-order-1001',
      customer_phone: '+821012340001',
      seat: { raw: 'A구역 12열 34번', section: 'A', row: '12', seat_no: '34' },
      items: [
        { name: 'Coca-Cola 350ml', quantity: 2, options: '얼음 적게', raw: '콜라 두 개 얼음 적게' },
        { name: 'Samosa', quantity: 1, options: null, raw: '사모사 하나' },
      ],
      store_id: 'vendor_a',
      status: 'pending',
      parse_confidence: 0.96,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: 'A구역 12열 34번 콜라 두 개 얼음 적게, 사모사 하나요',
      created_at: minutesAgo(3),
      updated_at: minutesAgo(3),
    },
    {
      order_id: 'mock-order-1002',
      customer_phone: '+821012340002',
      seat: { raw: 'B 7열쯤 18', section: 'B', row: '7', seat_no: '18' },
      items: [{ name: 'Nachos', quantity: 2, options: '치즈 추가', raw: '나초 두개 치즈 많이' }],
      store_id: 'vendor_a',
      status: 'pending',
      parse_confidence: 0.54,
      needs_clarification: true,
      clarification_reason: '좌석 열 정보와 메뉴 옵션을 고객에게 확인해야 합니다.',
      raw_message: 'B 7열쯤 18 나초 두개 치즈 많이',
      created_at: minutesAgo(11),
      updated_at: minutesAgo(11),
    },
    {
      order_id: 'mock-order-1003',
      customer_phone: '+821012340003',
      seat: { raw: 'C구역 4열 09번', section: 'C', row: '4', seat_no: '09' },
      items: [{ name: 'Hot Dog', quantity: 3, options: '양파 제외', raw: '핫도그 세 개 양파 빼고' }],
      store_id: 'vendor_a',
      status: 'accepted',
      parse_confidence: 0.91,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: 'C구역 4열 09번 핫도그 세 개 양파 빼고',
      created_at: minutesAgo(7),
      updated_at: minutesAgo(6),
    },
    {
      order_id: 'mock-order-1004',
      customer_phone: '+821012340004',
      seat: { raw: 'D 21 5', section: 'D', row: '21', seat_no: '5' },
      items: [
        { name: 'Bottled Water', quantity: 2, options: '차갑게', raw: '찬물 두 병' },
        { name: 'French Fries', quantity: 1, options: null, raw: '감자튀김 하나' },
      ],
      store_id: 'vendor_a',
      status: 'preparing',
      parse_confidence: 0.88,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: 'D 21 5 찬물 두 병 감자튀김 하나',
      created_at: minutesAgo(9),
      updated_at: minutesAgo(4),
    },
    {
      order_id: 'mock-order-1005',
      customer_phone: '+821012340005',
      seat: { raw: 'E구역 2열 41번', section: 'E', row: '2', seat_no: '41' },
      items: [{ name: 'Chicken Tenders', quantity: 1, options: '매운 소스', raw: '치킨텐더 매운 소스' }],
      store_id: 'vendor_a',
      status: 'ready',
      parse_confidence: 0.98,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: 'E구역 2열 41번 치킨텐더 매운 소스',
      created_at: minutesAgo(5),
      updated_at: minutesAgo(1),
    },
    {
      order_id: 'mock-order-0998',
      customer_phone: '+821012340098',
      seat: { raw: 'A구역 3열 12번', section: 'A', row: '3', seat_no: '12' },
      items: [{ name: 'Coca-Cola 350ml', quantity: 1, options: null, raw: '콜라 하나' }],
      store_id: 'vendor_a',
      status: 'completed',
      parse_confidence: 0.99,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: 'A구역 3열 12번 콜라 하나',
      created_at: minutesAgo(24),
      updated_at: minutesAgo(15),
    },
    {
      order_id: 'mock-other-store',
      customer_phone: '+821012349999',
      seat: { raw: 'Z구역 1열 1번', section: 'Z', row: '1', seat_no: '1' },
      items: [{ name: 'Samosa', quantity: 2, options: null, raw: '사모사 두 개' }],
      store_id: 'vendor_b',
      status: 'pending',
      parse_confidence: 0.95,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: 'Z구역 1열 1번 사모사 두 개',
      created_at: minutesAgo(2),
      updated_at: minutesAgo(2),
    },
  ]
}

let mockOrders = seedMockOrders()
let mockSequence = 2000
let mockTick = 0

interface MockSubscriber {
  storeId: string
  callbacks: StreamCallbacks
}

const mockSubscribers = new Set<MockSubscriber>()
let mockBrokerTimer: number | null = null

function broadcastMock(event: OrderStreamEvent) {
  for (const subscriber of mockSubscribers) {
    if (subscriber.storeId === event.data.store_id) {
      subscriber.callbacks.onEvent(clone(event))
    }
  }
}

function createIncomingMockOrder(storeId: string): Order {
  mockSequence += 1
  const isUnclear = mockSequence % 3 === 0
  const sections = ['A', 'B', 'C', 'D', 'E']
  const section = sections[mockSequence % sections.length]
  const row = String((mockSequence % 18) + 1)
  const seatNo = String((mockSequence % 48) + 1)
  const now = new Date().toISOString()

  return {
    order_id: `mock-order-${mockSequence}`,
    customer_phone: `+82105555${String(mockSequence).slice(-4)}`,
    seat: {
      raw: `${section}구역 ${row}열 ${seatNo}번`,
      section,
      row,
      seat_no: seatNo,
    },
    items: isUnclear
      ? [{ name: 'Coca-Cola 350ml', quantity: 2, options: null, raw: '콜라 큰 거 두 개' }]
      : [
          { name: 'Hot Dog', quantity: 2, options: '머스터드 추가', raw: '핫도그 두 개 머스터드 추가' },
          { name: 'Bottled Water', quantity: 1, options: '차갑게', raw: '찬물 한 병' },
        ],
    store_id: storeId,
    status: 'pending',
    parse_confidence: isUnclear ? 0.62 : 0.94,
    needs_clarification: isUnclear,
    clarification_reason: isUnclear ? '메뉴 크기 옵션을 확인해야 합니다.' : null,
    raw_message: isUnclear
      ? `${section}구역 ${row}열 ${seatNo}번 콜라 큰 거 두 개`
      : `${section}구역 ${row}열 ${seatNo}번 핫도그 두 개 머스터드 추가, 찬물 한 병`,
    created_at: now,
    updated_at: now,
  }
}

function runMockBrokerTick() {
  mockTick += 1
  const activeStores = [...new Set([...mockSubscribers].map((subscriber) => subscriber.storeId))]

  for (const storeId of activeStores) {
    if (mockTick % 2 === 1) {
      const order = createIncomingMockOrder(storeId)
      mockOrders = [order, ...mockOrders]
      broadcastMock({ event: 'order.created', data: order })
      continue
    }

    const candidate = [...mockOrders]
      .filter((order) => order.store_id === storeId && TRANSITIONS[order.status].length > 0)
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0]

    if (!candidate) continue
    const nextStatus = TRANSITIONS[candidate.status][0]
    const updated: Order = {
      ...candidate,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    }
    mockOrders = mockOrders.map((order) => (order.order_id === updated.order_id ? updated : order))
    broadcastMock({ event: 'order.updated', data: updated })
  }
}

function startMockBroker() {
  if (mockBrokerTimer !== null || mockSubscribers.size === 0) return
  mockBrokerTimer = window.setInterval(runMockBrokerTick, 9_000)
}

function stopMockBrokerIfIdle() {
  if (mockSubscribers.size > 0 || mockBrokerTimer === null) return
  window.clearInterval(mockBrokerTimer)
  mockBrokerTimer = null
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }

    let timer = 0
    const handleAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', handleAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', handleAbort, { once: true })
  })
}

function createMockApi(config: DashboardConfig): OrdersApi {
  const storeId = config.storeId.trim()
  if (!storeId) throw new Error('VITE_STORE_ID가 비어 있습니다.')

  const list = async (signal?: AbortSignal): Promise<Order[]> => {
    await delay(320, signal)
    return clone(mockOrders.filter((order) => order.store_id === storeId))
  }

  const patchStatus = async (
    orderId: string,
    status: OrderStatus,
    signal?: AbortSignal,
  ): Promise<Order> => {
    await delay(420, signal)
    const current = mockOrders.find((order) => order.order_id === orderId && order.store_id === storeId)
    if (!current) throw new ApiError('해당 주문을 찾을 수 없습니다.', 404)
    if (!TRANSITIONS[current.status].includes(status)) {
      throw new ApiError(`${current.status}에서 ${status}(으)로 바꿀 수 없습니다.`, 409)
    }

    const updated: Order = { ...current, status, updated_at: new Date().toISOString() }
    mockOrders = mockOrders.map((order) => (order.order_id === orderId ? updated : order))
    broadcastMock({ event: 'order.updated', data: updated })
    return clone(updated)
  }

  const subscribe = (callbacks: StreamCallbacks): StreamHandle => {
    let disposed = false
    let connectionTimer: number | null = null
    const subscriber: MockSubscriber = { storeId, callbacks }

    const connect = (phase: 'connecting' | 'reconnecting') => {
      if (disposed) return
      if (connectionTimer !== null) window.clearTimeout(connectionTimer)
      callbacks.onState?.({ phase, attempt: phase === 'reconnecting' ? 1 : 0 })
      connectionTimer = window.setTimeout(() => {
        if (disposed) return
        connectionTimer = null
        callbacks.onState?.({ phase: 'open', attempt: 0 })
        callbacks.onSnapshot?.(clone(mockOrders.filter((order) => order.store_id === storeId)))
      }, 180)
    }

    mockSubscribers.add(subscriber)
    startMockBroker()
    connect('connecting')

    return {
      reconnect: () => connect('reconnecting'),
      dispose: () => {
        if (disposed) return
        disposed = true
        if (connectionTimer !== null) window.clearTimeout(connectionTimer)
        mockSubscribers.delete(subscriber)
        stopMockBrokerIfIdle()
        callbacks.onState?.({ phase: 'closed', attempt: 0 })
      },
    }
  }

  return { list, patchStatus, subscribe }
}

export function createOrdersApi(config: DashboardConfig): OrdersApi {
  return config.mode === 'real' ? createRealApi(config) : createMockApi(config)
}
